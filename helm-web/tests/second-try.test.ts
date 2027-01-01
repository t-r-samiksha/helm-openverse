import test from "node:test";
import assert from "node:assert/strict";
import { adaptionChat } from "../lib/adaption.ts";

test("a hanging request is asked again and then stopped", async (t) => {
  let calls = 0;
  let stopped = false;
  t.mock.method(globalThis, "fetch", (_url: string, init: RequestInit) => {
    if (++calls === 2) return Promise.resolve(Response.json({ choices: [{ message: { content: "done" } }] }));
    return new Promise((_, reject) => init.signal!.addEventListener("abort", () => { stopped = true; reject(new Error("stopped")); }));
  });
  assert.equal(await adaptionChat("m", [], { secondTryMs: 20 }), "done");
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual([calls, stopped], [2, true]);
});

test("a quick answer is asked for only once", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; return Response.json({ choices: [{ message: { content: "done" } }] }); });
  await adaptionChat("m", [], { secondTryMs: 20 });
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(calls, 1);
});
