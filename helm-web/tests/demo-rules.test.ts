import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { cleanPath, demoCost } from "../lib/demo-rules.ts";

test("visitors can try the product", () => {
  for (const p of ["search", "challenge", "review", "items/5/complete", "followup/draft", "followup/resolve", "channels/5/messages", "rooms"]) assert.notEqual(demoCost("POST", `/api/${p}`), null, p);
  assert.equal(demoCost("GET", "/api/items"), 0);
  assert.equal(demoCost("POST", "/api/pipeline"), 8);
});
test("everything else is off in the demo", () => {
  for (const [m, p] of [["POST", "integrations"], ["DELETE", "integrations/5"], ["DELETE", "meetings/5"], ["POST", "send/5"], ["POST", "pipeline/supervise"], ["GET", "evals/run"], ["GET", "workflows/insights"], ["POST", "reminders/trigger"], ["POST", "something-new"], ["PATCH", "projects/5"]]) assert.equal(demoCost(m, `/api/${p}`), null, `${m} ${p}`);
});
test("a disguised address is read as the real one", () => {
  assert.equal(cleanPath("/api/%69ntegrations/"), "/api/integrations");
  assert.equal(demoCost("GET", "/api/%65vals/run"), null);
  assert.equal(demoCost("POST", "/api//pipeline/"), 8);
  assert.equal(cleanPath("/api/%zz"), null);
  assert.equal(demoCost("GET", "/api/%zz"), null);
});
test("the rules point at routes that exist", () => {
  assert.ok(["pipeline", "transcribe", "challenge", "search", "review", "risk-scan"].every((r) => readdirSync("app/api").includes(r)));
});
