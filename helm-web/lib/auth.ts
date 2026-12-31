/**
 * Server-side identity and roles for every API route.
 *
 * proxy.ts calls authorize() for all /api/* requests (deny by default), and the
 * most sensitive routes call requireLead() again themselves, so a mistake in
 * the proxy matcher can never expose follow-up approval.
 *
 * The caller is identified ONLY from a verified Supabase access token. A role,
 * user id or name sent in a request body or custom header is never trusted.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { ALL, NOBODY, SINGLE } from "@/lib/db";

export const LEAD_ROLES = ["manager", "vp", "admin"];

export type Caller =
  | { kind: "user"; id: string; role: string; name: string; isLead: boolean; workspace: string; isDemo: boolean }
  | { kind: "service"; isLead: true; workspace: string; isDemo: false };

export type Access = "public" | "member" | "lead" | "service";

/** Unattended callers (n8n / cron) may use these with HELM_CRON_SECRET. */
const SERVICE_ROUTES = [
  /^\/api\/risk-scan$/,
  /^\/api\/followup\/draft$/, // risk-scan drafts (never sends) a follow-up
  /^\/api\/reminders\/trigger$/,
  /^\/api\/workflows\/(risk-monitor|reminder|weekly-report)$/,
  /^\/api\/webhooks\//,
  /^\/api\/cron\/daily$/,
];

/** Any signed-in teammate. Everything not listed here needs a lead. */
const MEMBER_ROUTES: { path: RegExp; methods: string[] }[] = [
  { path: /^\/api\/items$/, methods: ["GET"] },
  { path: /^\/api\/items\/[^/]+$/, methods: ["GET"] },
  { path: /^\/api\/items\/[^/]+\/trust$/, methods: ["GET"] },
  { path: /^\/api\/items\/[^/]+\/complete$/, methods: ["POST"] },
  { path: /^\/api\/meetings$/, methods: ["GET", "POST"] },
  { path: /^\/api\/meetings\/record$/, methods: ["POST"] },
  { path: /^\/api\/meetings\/[^/]+$/, methods: ["GET"] },
  { path: /^\/api\/rooms(\/[^/]+)?$/, methods: ["GET", "POST", "PATCH"] },
  { path: /^\/api\/channels$/, methods: ["GET", "POST"] },
  { path: /^\/api\/channels\/[^/]+\/messages$/, methods: ["GET", "POST"] },
  { path: /^\/api\/dms\/[^/]+$/, methods: ["POST"] },
  { path: /^\/api\/calendar$/, methods: ["GET"] },
  { path: /^\/api\/reminders$/, methods: ["GET", "POST"] },
  { path: /^\/api\/decisions$/, methods: ["GET"] },
  { path: /^\/api\/contradictions$/, methods: ["GET"] },
  { path: /^\/api\/search$/, methods: ["POST"] },
  { path: /^\/api\/challenge$/, methods: ["POST"] },
  { path: /^\/api\/projects$/, methods: ["GET"] },
  { path: /^\/api\/projects\/[^/]+$/, methods: ["GET"] },
  { path: /^\/api\/projects\/[^/]+\/(brief|documents)$/, methods: ["GET", "POST"] },
  { path: /^\/api\/settings\/health$/, methods: ["GET"] },
];

export function accessFor(pathname: string, method: string): Access {
  const path = pathname.replace(/\/+$/, "");
  if (/^\/api\/auth\/(login|logout|signup|demo|invite)$/.test(path)) return "public";
  if (SERVICE_ROUTES.some((r) => r.test(path))) return "service";
  const m = method === "HEAD" ? "GET" : method;
  if (path === "/api/setup-db" && m !== "GET") return "service";
  if (MEMBER_ROUTES.some((r) => r.path.test(path) && r.methods.includes(m))) return "member";
  return "lead";
}

function bearer(req: Request): string | null {
  return req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null;
}

function isServiceSecret(token: string): boolean {
  const h = (s: string) => createHash("sha256").update(s).digest();
  // HELM_CRON_SECRET is for n8n; Vercel's own daily job sends CRON_SECRET.
  return [process.env.HELM_CRON_SECRET, process.env.CRON_SECRET].some(
    (secret) => !!secret && secret.length >= 24 && timingSafeEqual(h(token), h(secret)) // unset or weak = disabled
  );
}

function serviceDb() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

// Short cache: a page load fires several API calls at once. 30s also bounds
// how long a demoted lead keeps access.
const TTL_MS = 30_000;
const cache = new Map<string, { caller: Caller; until: number }>();

/** Dropped connections are common on campus Wi-Fi: retry a read twice. */
async function retryRead<T>(read: () => Promise<T>, failed: (r: T) => boolean): Promise<T> {
  let result = await read();
  for (let i = 1; i <= 2 && failed(result); i++) {
    await new Promise((r) => setTimeout(r, 150 * i));
    result = await read();
  }
  return result;
}

type Profile = { name: string | null; role: string | null; workspace: string; isDemo: boolean };

async function loadProfile(db: ReturnType<typeof serviceDb>, id: string): Promise<{ data: Profile | null; error: unknown }> {
  const { data, error } = await db.from("users").select("name, role, project_id, projects(is_demo)").eq("id", id).maybeSingle();
  if (!error) {
    const project = data?.projects as unknown as { is_demo: boolean } | null;
    return { data: data && { name: data.name, role: data.role, workspace: data.project_id ?? NOBODY, isDemo: !!project?.is_demo }, error: null };
  }
  // Before supabase/workspaces.sql has been run there is only one workspace.
  if (error.code !== "42703" && error.code !== "PGRST200") return { data: null, error };
  const old = await db.from("users").select("name, role").eq("id", id).maybeSingle();
  return { data: old.data && { ...old.data, workspace: SINGLE, isDemo: false }, error: old.error };
}

/** Changes that would spoil the shared demo for the next visitor, or cost money. */
const OFF_IN_DEMO = /^\/api\/(admin|integrations|evals|send|projects$|projects\/[^/]+$|projects\/[^/]+\/documents)/;

/** Who is calling, or null when there is no valid session. */
export async function getCaller(req: Request): Promise<Caller | null> {
  const token = bearer(req);
  if (!token) return null;
  if (isServiceSecret(token)) return { kind: "service", isLead: true, workspace: ALL, isDemo: false };

  const key = createHash("sha256").update(token).digest("hex");
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.caller;

  const db = serviceDb();
  const isOutage = (e: { status?: number } | null) =>
    !!e && (e.status === undefined || e.status === 0 || e.status >= 500);
  const { data, error } = await retryRead(
    () => db.auth.getUser(token),
    (r) => isOutage(r.error)
  );
  if (error || !data.user) {
    // An outage must not look like "you are logged out".
    if (isOutage(error)) throw new Error("Could not reach the login service. Please try again.");
    return null;
  }

  const userId = data.user.id;
  const { data: profile, error: profileErr } = await retryRead(
    async () => await loadProfile(db, userId),
    (r) => !!r.error
  );
  if (profileErr) throw new Error("Could not load your profile. Please try again.");

  const role = profile?.role ?? "employee";
  const caller: Caller = {
    kind: "user",
    id: data.user.id,
    role,
    name: profile?.name ?? "",
    isLead: LEAD_ROLES.includes(role),
    workspace: profile?.workspace ?? NOBODY,
    isDemo: profile?.isDemo ?? false,
  };
  if (cache.size > 500) cache.clear();
  cache.set(key, { caller, until: Date.now() + TTL_MS });
  return caller;
}

const deny = (status: number, error: string) => Response.json({ error }, { status });

/** Returns a Response to send when access is refused, or null when allowed. */
export async function authorize(req: Request, access: Access): Promise<Response | null> {
  if (access === "public") return null;
  let caller: Caller | null;
  try {
    caller = await getCaller(req);
  } catch (e) {
    return deny(503, e instanceof Error ? e.message : "Login check failed");
  }
  if (!caller) return deny(401, "Please sign in.");
  if (caller.kind === "service") {
    return access === "service" ? null : deny(403, "The automation key cannot use this route.");
  }
  if (access !== "member" && !caller.isLead) {
    return deny(403, "Only a team lead can do this.");
  }
  if (caller.isDemo && !["GET", "HEAD"].includes(req.method) && OFF_IN_DEMO.test(new URL(req.url).pathname)) {
    return deny(403, "This is turned off in the demo. Create a free account to use it.");
  }
  return null;
}

/** For approval-type routes: a signed-in human lead. Automation is refused. */
export async function requireLead(
  req: Request
): Promise<{ user: Extract<Caller, { kind: "user" }>; denied?: never } | { denied: Response; user?: never }> {
  const denied = await authorize(req, "lead");
  if (denied) return { denied };
  const caller = await getCaller(req);
  if (!caller || caller.kind !== "user") return { denied: deny(401, "Please sign in.") };
  return { user: caller };
}

/** For member routes that act as the caller (chat). */
export async function requireUser(
  req: Request
): Promise<{ user: Extract<Caller, { kind: "user" }>; denied?: never } | { denied: Response; user?: never }> {
  const denied = await authorize(req, "member");
  if (denied) return { denied };
  const caller = await getCaller(req);
  if (!caller || caller.kind !== "user") return { denied: deny(401, "Please sign in.") };
  return { user: caller };
}
