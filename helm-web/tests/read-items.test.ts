import assert from "node:assert/strict";
import { test } from "node:test";
import { firstReadable, readItems } from "../lib/read-items.ts";

const good = '{"items":[{"text":"Book the hall"}]}';

test("reads a list with words around it", () => assert.equal(readItems("Here:\n" + good + "\nDone").length, 1));
test("refuses broken, empty and wrong-shaped replies", () => {
  for (const bad of ["", "sorry", '{"items":[{"text":"Book', '{"items":[{"a":1}{"b":2}]}', '{"answer":[]}']) assert.throws(() => readItems(bad));
});
test("a meeting with nothing agreed is a valid empty list", () => assert.deepEqual(readItems('{"items":[]}'), []));
test("a broken reply goes to the next note-taker", async () => {
  const r = await firstReadable([async () => '{"items":[{', async () => good]);
  assert.equal(r.items.length, 1);
});
test("a meeting too long for the first goes to the next", async () => {
  const r = await firstReadable([async () => { throw new Error("413 Request too large"); }, async () => good]);
  assert.equal(r.items.length, 1);
});
test("stops at the first good answer", async () => {
  let calls = 0;
  await firstReadable([async () => good, async () => (calls++, good)]);
  assert.equal(calls, 0);
});
test("fails clearly when every note-taker fails", async () => assert.rejects(firstReadable([async () => "no"]), /readable/));
