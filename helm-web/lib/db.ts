/**
 * The one server-side database client for request handlers.
 *
 * It uses the service key, so the database's own access rules do not apply.
 * Instead, every call is limited to the caller's workspace here: reads, edits
 * and deletes get a workspace filter, and new rows get the workspace id. The
 * workspace comes from proxy.ts, which sets it from the verified session.
 * A call that cannot be tied to a workspace is refused.
 */
import { createClient } from "@supabase/supabase-js";

export const WORKSPACE_HEADER = "x-helm-workspace";
/** Automation with the cron secret works across all workspaces. */
export const ALL = "all";
/** The database has not been upgraded with workspaces.sql yet. */
export const SINGLE = "single";
/** Signed in, but in no workspace: matches nothing. */
export const NOBODY = "00000000-0000-0000-0000-000000000000";

const COLUMN: Record<string, string> = { projects: "id", integration_configs: "workspace_id" };
for (const t of [
  "items", "meetings", "contradictions", "users", "rooms", "channels", "channel_members", "messages", "documents",
  "document_chunks", "transcript_chunks", "item_embeddings", "escalation_logs", "reminders", "reports", "project_briefs",
  "audit_logs", "adaptive_thresholds", "owner_profiles", "agent_prompts",
]) COLUMN[t] = "project_id";

const SEARCHES = ["match_items", "match_transcript_chunks", "match_document_chunks"];

/** Rewrites one database call so it can only touch `workspace`. */
export function limitTo(workspace: string, url: string, method: string, body: string | null): { url: string; body: string | null } {
  const u = new URL(url);
  const path = u.pathname.match(/\/rest\/v1\/(.+)$/)?.[1];
  if (!path || workspace === ALL || workspace === SINGLE) return { url, body };

  if (path.startsWith("rpc/")) {
    if (!SEARCHES.includes(path.slice(4))) throw new Error(`"${path}" is not allowed here.`);
    return { url, body: JSON.stringify({ ...JSON.parse(body || "{}"), filter_project: workspace }) };
  }
  const column = COLUMN[path];
  if (!column) throw new Error(`"${path}" has no workspace rule in lib/db.ts.`);

  if (method === "POST") {
    if (path === "projects") throw new Error("Workspaces are created at sign-up.");
    const own = (row: object) => ({ ...row, [column]: workspace });
    const rows = JSON.parse(body || "{}");
    const columns = u.searchParams.get("columns");
    if (columns && !columns.includes(`"${column}"`)) u.searchParams.set("columns", `${columns},"${column}"`);
    return { url: u.toString(), body: JSON.stringify(Array.isArray(rows) ? rows.map(own) : own(rows)) };
  }
  // Replaces any workspace filter the request asked for.
  u.searchParams.set(column, `eq.${workspace}`);
  if (method === "PATCH" && body) {
    const change = JSON.parse(body);
    delete change[column === "id" ? "project_id" : column];
    return { url: u.toString(), body: JSON.stringify(change) };
  }
  return { url: u.toString(), body };
}

async function currentWorkspace(): Promise<string> {
  const { headers } = await import("next/headers");
  const id = (await headers()).get(WORKSPACE_HEADER);
  if (!id) throw new Error("This request is not tied to a workspace.");
  return id;
}

export const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: async (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      if (!url.includes("/rest/v1/")) return fetch(input, init);
      const call = limitTo(await currentWorkspace(), url, init?.method ?? "GET", typeof init?.body === "string" ? init.body : null);
      return fetch(call.url, { ...init, body: call.body ?? undefined });
    },
  },
});
