/**
 * Connected tools. Jira, Asana and Linear receive tasks; Slack and Microsoft
 * Teams receive messages. Each workspace connects its own accounts, and keys
 * are encrypted before they are stored.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { supabase } from "@/lib/db";

export const TASK_TOOLS = ["Jira", "Asana", "Linear"] as const;
export const CHAT_TOOLS = ["Slack", "Microsoft Teams"] as const;
export type Tool = (typeof TASK_TOOLS)[number] | (typeof CHAT_TOOLS)[number];
export const TOOLS: Tool[] = [...TASK_TOOLS, ...CHAT_TOOLS];
export const isTaskTool = (t: string): t is (typeof TASK_TOOLS)[number] => (TASK_TOOLS as readonly string[]).includes(t);

export type Settings = { site?: string; email?: string; project?: string; projectId?: string; label?: string };
export type OutgoingTask = { text: string; owner: string | null; due: string | null; quote: string | null; meeting: string | null; link: string };
export type Sent = { key: string; url: string };

/** A problem the person can fix; its message is shown to them. */
export class ToolError extends Error {}

// -- Secrets ------------------------------------------------------------------
const key = () => createHash("sha256").update(`helm-integrations:${process.env.SUPABASE_SERVICE_ROLE_KEY}`).digest();
export function seal(text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}
export function open(sealed: string): string {
  const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString("utf8");
}

// -- What people type ---------------------------------------------------------
const host = (raw: string) => {
  try {
    const u = new URL(/^https?:\/\//.test(raw) ? raw : `https://${raw}`);
    return u.protocol === "https:" && !u.port && !u.username ? u.hostname.toLowerCase() : "";
  } catch {
    return "";
  }
};

/** Cleans the form and refuses addresses that are not the tool's own, so Helm can never be pointed elsewhere. */
export function readForm(tool: Tool, form: Record<string, unknown>): { settings: Settings; secret: string } {
  const get = (k: string) => String(form[k] ?? "").trim();
  const secret = get("secret");
  if (!secret) throw new ToolError(isTaskTool(tool) ? "Paste the API token." : "Paste the webhook address.");
  if (tool === "Jira") {
    const site = host(get("site"));
    if (!/^[a-z0-9-]+\.atlassian\.net$/.test(site)) throw new ToolError("The Jira address should look like yourteam.atlassian.net.");
    if (!get("email").includes("@")) throw new ToolError("Enter the email you use for Jira.");
    const project = get("project").toUpperCase();
    if (!/^[A-Z][A-Z0-9_]{1,20}$/.test(project)) throw new ToolError("Enter the project key, for example FEST.");
    return { settings: { site, email: get("email"), project }, secret };
  }
  if (tool === "Asana") {
    const raw = get("project");
    const projectId = raw.match(/\/project\/(\d+)/)?.[1] ?? raw.match(/\/0\/(\d+)/)?.[1] ?? raw.match(/^\d+$/)?.[0];
    if (!projectId) throw new ToolError("Open the project in Asana and paste its link.");
    return { settings: { projectId }, secret };
  }
  if (tool === "Linear") {
    const project = get("project").toUpperCase();
    if (!/^[A-Z0-9]{1,10}$/.test(project)) throw new ToolError("Enter the team's short code, for example ENG.");
    return { settings: { project }, secret };
  }
  const h = host(secret);
  const ok = tool === "Slack" ? h === "hooks.slack.com" : /\.(webhook\.office\.com|logic\.azure\.com|api\.powerplatform\.com)$/.test(h);
  if (!ok) throw new ToolError(tool === "Slack" ? "A Slack webhook starts with https://hooks.slack.com." : "That does not look like a Teams webhook address.");
  return { settings: {}, secret };
}

// -- Talking to each tool -----------------------------------------------------
async function call(tool: Tool, url: string, init: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new ToolError(`Could not reach ${tool}. Check the address and try again.`);
  }
  const text = await res.text();
  let body: unknown = text;
  try { body = JSON.parse(text); } catch { /* chat webhooks answer in plain text */ }
  if (res.ok) return body;
  console.error(`${tool} answered ${res.status}:`, text.slice(0, 300));
  if (res.status === 401 || res.status === 403) throw new ToolError(`${tool} did not accept the login. Check the token and its permissions.`);
  if (res.status === 404) throw new ToolError(`${tool} could not find that project, or this account cannot see it.`);
  if (res.status === 429) throw new ToolError(`${tool} is busy. Please try again in a minute.`);
  throw Object.assign(new ToolError(`${tool} could not do that (error ${res.status}).`), { body });
}

const json = { "Content-Type": "application/json", Accept: "application/json" };
const jiraAuth = (s: Settings, secret: string) => ({ ...json, Authorization: `Basic ${Buffer.from(`${s.email}:${secret}`).toString("base64")}` });

async function linear<T>(secret: string, query: string, variables: object): Promise<T> {
  const r = (await call("Linear", "https://api.linear.app/graphql", {
    method: "POST", headers: { ...json, Authorization: secret }, body: JSON.stringify({ query, variables }),
  })) as { data?: T; errors?: { message: string }[] };
  if (r.errors?.length || !r.data) throw new ToolError(`Linear said: ${r.errors?.[0]?.message ?? "no answer"}`);
  return r.data;
}

/** Checks the login for real and fills in names. Chat tools get a hello message. */
export async function connect(tool: Tool, s: Settings, secret: string): Promise<Settings> {
  if (tool === "Jira") {
    // Atlassian answers a wrong address and a wrong project the same way, so check the address first.
    const site = await fetch(`https://${s.site}/_edge/tenant_info`, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (site?.status === 404) throw new ToolError(`There is no Jira site at ${s.site}. Open your board and copy the address from your browser.`);
    const p = (await call(tool, `https://${s.site}/rest/api/3/project/${s.project}`, { headers: jiraAuth(s, secret) })) as { name: string };
    return { ...s, label: p.name };
  }
  if (tool === "Asana") {
    const p = (await call(tool, `https://app.asana.com/api/1.0/projects/${s.projectId}?opt_fields=name`, { headers: { ...json, Authorization: `Bearer ${secret}` } })) as { data: { name: string } };
    return { ...s, label: p.data.name };
  }
  if (tool === "Linear") {
    const d = await linear<{ teams: { nodes: { id: string; name: string }[] } }>(secret, "query($key: String!) { teams(filter: { key: { eq: $key } }) { nodes { id name } } }", { key: s.project });
    const team = d.teams.nodes[0];
    if (!team) throw new ToolError(`Linear has no team with the code ${s.project}.`);
    return { ...s, projectId: team.id, label: team.name };
  }
  await say(tool, secret, "Helm is connected. Reminders and weekly reports will appear here.");
  return { ...s, label: "Channel connected" };
}

const details = (t: OutgoingTask) =>
  [t.owner && `Owner: ${t.owner}`, t.quote && `Said in ${t.meeting ?? "the meeting"}: "${t.quote}"`, `Proof in Helm: ${t.link}`].filter(Boolean) as string[];

export async function createTask(tool: (typeof TASK_TOOLS)[number], s: Settings, secret: string, t: OutgoingTask): Promise<Sent> {
  const title = t.text.slice(0, 250);
  if (tool === "Jira") {
    const fields = {
      project: { key: s.project },
      summary: title,
      issuetype: { name: "Task" },
      description: { type: "doc", version: 1, content: details(t).map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) },
    };
    const post = (extra: object) =>
      call(tool, `https://${s.site}/rest/api/3/issue`, { method: "POST", headers: jiraAuth(s, secret), body: JSON.stringify({ fields: { ...fields, ...extra } }) }) as Promise<{ key: string }>;
    // Some Jira projects hide the due date field and refuse the whole task.
    const made = await post(t.due ? { duedate: t.due } : {}).catch((e) => {
      if (t.due && JSON.stringify(e?.body ?? "").includes("duedate")) return post({});
      throw e;
    });
    return { key: made.key, url: `https://${s.site}/browse/${made.key}` };
  }
  if (tool === "Asana") {
    const made = (await call(tool, "https://app.asana.com/api/1.0/tasks?opt_fields=permalink_url", {
      method: "POST", headers: { ...json, Authorization: `Bearer ${secret}` },
      body: JSON.stringify({ data: { name: title, notes: details(t).join("\n"), projects: [s.projectId], ...(t.due && { due_on: t.due }) } }),
    })) as { data: { gid: string; permalink_url: string } };
    return { key: "Asana task", url: made.data.permalink_url };
  }
  const d = await linear<{ issueCreate: { success: boolean; issue: { identifier: string; url: string } | null } }>(
    secret,
    "mutation($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { identifier url } } }",
    { input: { teamId: s.projectId, title, description: details(t).join("\n\n"), ...(t.due && { dueDate: t.due }) } }
  );
  if (!d.issueCreate.issue) throw new ToolError("Linear did not create the issue.");
  return { key: d.issueCreate.issue.identifier, url: d.issueCreate.issue.url };
}

async function say(tool: Tool, webhook: string, text: string) {
  const body = tool === "Slack"
    ? { text }
    : {
        type: "message",
        attachments: [{
          contentType: "application/vnd.microsoft.card.adaptive",
          content: { $schema: "http://adaptivecards.io/schemas/adaptive-card.json", type: "AdaptiveCard", version: "1.4", body: text.split("\n").map((line) => ({ type: "TextBlock", text: line, wrap: true })) },
        }],
      };
  await call(tool, webhook, { method: "POST", headers: json, body: JSON.stringify(body) });
}

/** Posts to every chat tool a workspace has connected. Never stops the work that called it. */
export async function announce(workspace: string | null | undefined, text: string): Promise<number> {
  if (!workspace) return 0;
  const { data, error } = await supabase.from("integration_configs").select("tool, secret").eq("workspace_id", workspace).in("tool", [...CHAT_TOOLS]);
  if (error) { console.error("Could not read connected tools:", error.message); return 0; }
  const done = await Promise.all((data ?? []).filter((c) => c.secret).map((c) =>
    say(c.tool, open(c.secret), text).then(() => true, (e) => (console.error(`${c.tool} message failed:`, e.message), false))
  ));
  return done.filter(Boolean).length;
}
