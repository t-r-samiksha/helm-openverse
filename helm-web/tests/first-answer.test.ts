import assert from "node:assert/strict";
import { test } from "node:test";
import { firstAnswer } from "../lib/retry.ts";

const after = <T,>(ms: number, value: T) => () => new Promise<T>((r) => setTimeout(r, ms, value));

test("a quick first answer means the others never start", async () => {
  let started = 0;
  assert.equal(await firstAnswer([after(5, "a"), async () => { started++; return "b"; }], 40), "a");
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(started, 0);
});
test("a slow first answer loses to the next, and is told to stop", async () => {
  let stopped = false;
  const slow = (stop: AbortSignal) => new Promise<string>((r) => { stop.addEventListener("abort", () => (stopped = true)); setTimeout(r, 300, "slow"); });
  assert.equal(await firstAnswer([slow, after(5, "b")], 20), "b");
  assert.equal(stopped, true);
});
test("a failure starts the next straight away", async () => {
  const t = Date.now();
  assert.equal(await firstAnswer([async () => { throw new Error("busy"); }, after(5, "b")], 5000), "b");
  assert.ok(Date.now() - t < 1000);
});
test("fails with the last error when all fail", async () => {
  await assert.rejects(firstAnswer([async () => { throw new Error("one"); }, async () => { throw new Error("two"); }], 5), /two/);
});
