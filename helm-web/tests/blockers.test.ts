import test from "node:test";
import assert from "node:assert/strict";
import { recurringBlockers, type BlockedItem } from "../lib/blockers.ts";

const item = (id: string, meeting: string, hint: string, depends_on: string[] = []): BlockedItem =>
  ({ id, text: `task ${id}`, owner: id, hints: [hint], depends_on, meeting_id: meeting, meeting_title: `Meeting ${meeting}` });

test("the same blocker in two meetings is reported with its tasks", () => {
  const r = recurringBlockers([item("a", "1", "database"), item("b", "2", "the db"), item("c", "2", "poster")], [[1, 0], [0.95, 0.1], [0, 1]]);
  assert.deepEqual(r, [{ blocker: "database", tasks: ["task a", "task b"], meetings: ["Meeting 1", "Meeting 2"], owners: ["a", "b"] }]);
});
test("one meeting is not a pattern", () => {
  assert.deepEqual(recurringBlockers([item("a", "1", "db"), item("b", "1", "db")], [[1, 0], [1, 0]]), []);
});
test("different wording still matches when both wait on the same task", () => {
  assert.equal(recurringBlockers([item("a", "1", "x", ["T"]), item("b", "2", "y", ["T"])], [[1, 0], [0, 1]]).length, 1);
});
test("unrelated blockers and empty input give nothing", () => {
  assert.deepEqual(recurringBlockers([item("a", "1", "x"), item("b", "2", "y")], [[1, 0], [0, 1]]), []);
  assert.deepEqual(recurringBlockers([], []), []);
});
