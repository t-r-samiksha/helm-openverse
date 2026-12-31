/**
 * The public demo: one shared workspace with a college fest team. Dates are
 * stored relative to today, and the whole workspace is rebuilt every few hours,
 * so each visitor finds it fresh.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getCaller } from "@/lib/auth";
import { datesFrom } from "@/lib/demo-dates";
import { DEMO_AI_POINTS } from "@/lib/demo-rules";
import seed from "./demo-seed.json";

export const DEMO_WORKSPACE = "de300000-0000-4000-8000-000000000001";
/** ".example" can never receive mail, and lib/mailer.ts refuses to send to it. */
const PEOPLE = [
  { name: "Priya", role: "manager", email: "priya@demo.helm.example" },
  { name: "Rahul", role: "employee", email: "rahul@demo.helm.example" },
  { name: "Ananya", role: "employee", email: "ananya@demo.helm.example" },
];
const FRESH_HOURS = 6;
/** Meetings visitors may add between two resets. */
export const DEMO_MEETINGS = 8;

const service = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

function must<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

async function people(db: SupabaseClient): Promise<Map<string, string>> {
  const have = must(await db.from("users").select("id, name").eq("project_id", DEMO_WORKSPACE)) ?? [];
  const ids = new Map(have.map((u) => [u.name as string, u.id as string]));
  for (const p of PEOPLE) {
    if (ids.has(p.name)) continue;
    const { data, error } = await db.auth.admin.createUser({ email: p.email, email_confirm: true, user_metadata: { name: p.name } });
    if (error) throw new Error(error.message);
    must(await db.from("users").insert({ id: data.user.id, email: p.email, name: p.name, role: p.role, project_id: DEMO_WORKSPACE }));
    ids.set(p.name, data.user.id);
  }
  return ids;
}

async function rebuild(db: SupabaseClient) {
  const ids = await people(db);
  const data = JSON.parse(datesFrom(JSON.stringify(seed), new Date())) as typeof seed;
  const ws = { project_id: DEMO_WORKSPACE };
  // Tasks, chunks and drafts go with their meeting; messages go with their channel.
  for (const table of ["rooms", "reports", "project_briefs", "audit_logs", "reminders", "contradictions", "escalation_logs", "items", "meetings", "channels"]) {
    must(await db.from(table).delete().eq("project_id", DEMO_WORKSPACE));
  }
  const add = async (table: string, rows: object[]) => must(await db.from(table).insert(rows.map((r) => ({ ...r, ...ws }))));
  const email = (name: string | null) => PEOPLE.find((p) => p.name === name)?.email ?? null;

  await add("meetings", data.meetings);
  await add("items", data.items.map((i) => ({ ...i, supersedes_id: null, owner_id: ids.get(i.owner) ?? null, owner_email: email(i.owner) })));
  for (const i of data.items) if (i.supersedes_id) must(await db.from("items").update({ supersedes_id: i.supersedes_id }).eq("id", i.id));
  await Promise.all([
    add("contradictions", data.contradictions),
    add("item_embeddings", data.item_embeddings),
    add("transcript_chunks", data.transcript_chunks),
    add("escalation_logs", data.escalation_logs),
    add("channels", data.channels),
  ]);
  await add("messages", data.messages.map(({ sender, ...m }) => ({ ...m, sender_id: ids.get(sender) })));
}

/** Rebuilds the demo when it is missing or stale. Only one request does the work. */
export async function refreshDemo(force = false) {
  const db = service();
  const { error } = await db.from("projects").upsert(
    { id: DEMO_WORKSPACE, name: "College fest", description: "A sample team planning a college tech fest.", is_demo: true },
    { onConflict: "id", ignoreDuplicates: true }
  );
  if (error) throw new Error(error.message);
  const stale = new Date(Date.now() - (force ? 0 : FRESH_HOURS * 3_600_000)).toISOString();
  const claimed = must(
    await db.from("projects").update({ demo_reset_at: new Date().toISOString(), demo_ai_points: 0 }).eq("id", DEMO_WORKSPACE)
      .or(`demo_reset_at.is.null,demo_reset_at.lt.${stale}`).select("id")
  );
  if (!claimed?.length) return false;
  try {
    await rebuild(db);
  } catch (e) {
    await db.from("projects").update({ demo_reset_at: null }).eq("id", DEMO_WORKSPACE);
    throw e;
  }
  return true;
}

/** A session for one of the sample people. There is no password to leak. */
export async function demoSession(role: "lead" | "member") {
  await refreshDemo();
  const { name, email } = PEOPLE[role === "lead" ? 0 : 1];
  const db = service();
  const me = must(await db.from("users").select("id").eq("project_id", DEMO_WORKSPACE).eq("name", name).single());
  // Visitors share this account, so undo anything one of them changed on it.
  const reset = await db.auth.admin.updateUserById(me!.id, { email, email_confirm: true });
  if (reset.error) throw new Error(reset.error.message);
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Two visitors arriving together replace each other's one-time link, so try again.
  let problem = "No session";
  for (let i = 0; i < 4; i++) {
    const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
    if (error) throw new Error(error.message);
    const signedIn = await anon.auth.verifyOtp({ token_hash: data.properties.hashed_token, type: "magiclink" });
    if (signedIn.data.session) return signedIn.data.session;
    problem = signedIn.error?.message ?? problem;
    await new Promise((r) => setTimeout(r, 200 + Math.random() * 600));
  }
  throw new Error(problem);
}

/** True when visitors have added as many meetings as one demo round allows. */
async function demoIsFull(): Promise<boolean> {
  const { count } = await service().from("meetings").select("id", { count: "exact", head: true }).eq("project_id", DEMO_WORKSPACE);
  return (count ?? 0) >= seed.meetings.length + DEMO_MEETINGS;
}
const DEMO_FULL = "The demo has had a lot of meetings added today. Create a free account to add your own.";

/** Takes AI points from this demo round; a refusal when they are used up. */
export async function spendDemo(points: number): Promise<Response | null> {
  if (!points) return null;
  const { data, error } = await service().rpc("spend_demo_points", { points, cap: DEMO_AI_POINTS });
  if (error) console.error("Demo counter failed:", error.message);
  if (data === true) return null;
  return Response.json({ error: "The demo has been busy today, so its AI is resting for a few hours. Create a free account to keep going." }, { status: 429 });
}

/** Refuses another meeting when the shared demo is full; null when it is fine to go on. */
export async function demoLimit(req: Request): Promise<Response | null> {
  const caller = await getCaller(req);
  if (!caller?.isDemo || !(await demoIsFull())) return null;
  return Response.json({ error: DEMO_FULL }, { status: 429 });
}
