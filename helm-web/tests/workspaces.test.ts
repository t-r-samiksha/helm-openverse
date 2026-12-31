import test from "node:test";
import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { datesFrom } from "../lib/demo-dates.ts";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
type Next = (id: string, ctx: object) => object;
// Lets Node find "@/lib/..." imports.
(nodeModule as unknown as { registerHooks(h: object): void }).registerHooks({ resolve: (id: string, ctx: object, next: Next) => next(id.startsWith("@/lib/") ? new URL(`../${id.slice(2)}.ts`, import.meta.url).href : id, ctx) });
const { limitTo } = await import("../lib/db.ts");
const tools = await import("../lib/integrations.ts");

const mine = "11111111-0000-4000-8000-000000000001";
const theirs = "22222222-0000-4000-8000-000000000002";
const url = (path: string) => `http://db.test/rest/v1/${path}`;
const filter = (u: string, c = "project_id") => new URL(u).searchParams.getAll(c);

test("reads, edits and deletes only reach the caller's workspace", () => {
  for (const m of ["GET", "HEAD", "DELETE", "PATCH"]) {
    assert.deepEqual(filter(limitTo(mine, url("items?id=eq.5"), m, null).url), [`eq.${mine}`]);
    assert.deepEqual(filter(limitTo(mine, url(`items?project_id=eq.${theirs}`), m, null).url), [`eq.${mine}`]);
  }
  assert.deepEqual(filter(limitTo(mine, url("projects"), "GET", null).url, "id"), [`eq.${mine}`]);
  assert.deepEqual(filter(limitTo(mine, url("integration_configs"), "GET", null).url, "workspace_id"), [`eq.${mine}`]);
});
test("new rows take the caller's workspace, whatever was sent", () => {
  assert.equal(JSON.parse(limitTo(mine, url("items"), "POST", JSON.stringify({ text: "a", project_id: theirs })).body!).project_id, mine);
  const many = limitTo(mine, url('items?columns="text"'), "POST", JSON.stringify([{ text: "a" }, { text: "b" }]));
  assert.ok(JSON.parse(many.body!).every((r: { project_id: string }) => r.project_id === mine));
  assert.equal(new URL(many.url).searchParams.get("columns"), '"text","project_id"');
});
test("an edit cannot move a row to another workspace", () => {
  assert.deepEqual(JSON.parse(limitTo(mine, url("items?id=eq.5"), "PATCH", JSON.stringify({ status: "done", project_id: theirs })).body!), { status: "done" });
});
test("search stays inside the workspace and unknown calls are refused", () => {
  assert.equal(JSON.parse(limitTo(mine, url("rpc/match_items"), "POST", JSON.stringify({ filter_project: theirs })).body!).filter_project, mine);
  assert.throws(() => limitTo(mine, url("rpc/anything"), "POST", "{}"));
  assert.throws(() => limitTo(mine, url("secrets"), "GET", null));
  assert.throws(() => limitTo(mine, url("projects"), "POST", "{}"));
});
test("demo dates follow today", () => {
  assert.equal(datesFrom("{{d+4}} | {{D+4}} | {{i-1}}", new Date("2026-12-29T06:00:00Z")), "2 January | January 2 | 2026-12-28");
});

test("keys are encrypted and tampering is noticed", () => {
  const sealed = tools.seal("secret-token");
  assert.ok(!sealed.includes("secret-token"));
  assert.notEqual(sealed, tools.seal("secret-token"));
  assert.equal(tools.open(sealed), "secret-token");
  assert.throws(() => tools.open(sealed.slice(0, -2) + (sealed.endsWith("AA") ? "BB" : "AA")));
});
test("only each tool's own addresses are accepted", () => {
  const jira = (site: string) => tools.readForm("Jira", { site, email: "a@b.c", project: "fest", secret: "x" });
  assert.deepEqual(jira("https://team.atlassian.net/jira/projects").settings, { site: "team.atlassian.net", email: "a@b.c", project: "FEST" });
  for (const bad of ["localhost", "169.254.169.254", "team.atlassian.net.evil.com", "http://team.atlassian.net", "team.atlassian.net:8080", "evil.com/team.atlassian.net"]) assert.throws(() => jira(bad), tools.ToolError, bad);
  for (const bad of ["http://hooks.slack.com/x", "https://hooks.slack.com.evil.com/x", "https://user@hooks.slack.com/x", "nope"]) assert.throws(() => tools.readForm("Slack", { secret: bad }), tools.ToolError, bad);
  assert.ok(tools.readForm("Microsoft Teams", { secret: "https://prod-1.centralindia.logic.azure.com/workflows/x" }));
  assert.throws(() => tools.readForm("Microsoft Teams", { secret: "https://webhook.office.com.evil.com/x" }), tools.ToolError);
  assert.equal(tools.readForm("Asana", { project: "https://app.asana.com/1/99/project/12345/list", secret: "x" }).settings.projectId, "12345");
  assert.equal(tools.readForm("Asana", { project: "https://app.asana.com/0/678/list", secret: "x" }).settings.projectId, "678");
});

const task = { text: "Confirm the stage vendor", owner: "Rahul", due: "2027-01-05", quote: "I will confirm by Tuesday", meeting: "Fest sync", link: "https://helm.test/items/1" };
type Call = { url: string; init: RequestInit };
async function withFetch<T>(answers: [number, unknown][], run: () => Promise<T>): Promise<{ result: T; calls: Call[] }> {
  const real = globalThis.fetch;
  const calls: Call[] = [];
  globalThis.fetch = (async (u: string, init: RequestInit) => {
    calls.push({ url: String(u), init });
    const [status, body] = answers.shift()!;
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  try { return { result: await run(), calls }; } finally { globalThis.fetch = real; }
}
test("Jira gets the task with its proof, and a hidden date field does not lose it", async () => {
  const s = { site: "team.atlassian.net", email: "a@b.c", project: "FEST" };
  const { result, calls } = await withFetch([[400, { errors: { duedate: "cannot be set" } }], [201, { key: "FEST-7" }]], () => tools.createTask("Jira", s, "tok", task));
  assert.deepEqual(result, { key: "FEST-7", url: "https://team.atlassian.net/browse/FEST-7" });
  const [first, second] = calls.map((c) => JSON.parse(String(c.init.body)).fields);
  assert.equal(first.duedate, "2027-01-05");
  assert.equal(second.duedate, undefined);
  assert.match(JSON.stringify(second.description), /I will confirm by Tuesday/);
});
test("Asana and Linear create the task", async () => {
  const a = await withFetch([[201, { data: { gid: "9", permalink_url: "https://app.asana.com/0/1/9" } }]], () => tools.createTask("Asana", { projectId: "1" }, "tok", task));
  assert.equal(a.result.url, "https://app.asana.com/0/1/9");
  assert.equal(JSON.parse(String(a.calls[0].init.body)).data.due_on, "2027-01-05");
  const l = await withFetch([[200, { data: { issueCreate: { success: true, issue: { identifier: "ENG-3", url: "https://linear.app/i/ENG-3" } } } }]], () => tools.createTask("Linear", { projectId: "team" }, "tok", task));
  assert.equal(l.result.key, "ENG-3");
  assert.equal(JSON.parse(String(l.calls[0].init.body)).variables.input.dueDate, "2027-01-05");
});
test("a wrong token says so in plain words", async () => {
  await assert.rejects(withFetch([[401, {}]], () => tools.connect("Asana", { projectId: "1" }, "bad")), /did not accept the login/);
});
