import test from "node:test";
import assert from "node:assert/strict";
import { weekSummary, type WeekItem } from "../lib/week-summary.ts";
import { briefLines } from "../lib/brief-lines.ts";

const item = (x: Partial<WeekItem>): WeekItem => ({ id: "x", supersedes_id: null, type: "action_item", text: "t", status: "open", meeting_id: "m1", created_at: "2026-12-28T10:00:00+00:00", ...x });

test("weekly report counts tasks, decisions and what each meeting produced", () => {
  const old = "2026-12-01T10:00:00+00:00";
  const s = weekSummary(
    [{ id: "m1", title: "Fest" }, { id: "m2", title: "Quiet" }],
    [item({}), item({ status: "blocked", created_at: old }), item({ status: "done" }), item({ status: "done", created_at: old }), item({ id: "new", supersedes_id: "old", type: "decision", text: "Venue moved" }), item({ id: "old", type: "decision", text: "Main hall" })],
    "2026-12-22T00:00:00.000Z"
  );
  assert.deepEqual([s.items_completed, s.items_pending, s.items_at_risk], [1, 1, 1]);
  assert.deepEqual(s.major_decisions, ["Venue moved"]);
  assert.deepEqual(s.meeting_roi_scores.map((m) => m.items_produced), [6, 0]);
});

test("a brief is shown without Markdown marks", () => {
  assert.deepEqual(briefLines("## 1. Goal\n\nRun the **fest**.\n- *Rahul*: lights [*Kickoff*]\n---\n**Team**\n| Who | What |\n|---|---|\n| Rahul | Lights |"), [
    { kind: "heading", text: "1. Goal" }, { kind: "text", text: "Run the fest." }, { kind: "bullet", text: "Rahul: lights [Kickoff]" },
    { kind: "heading", text: "Team" }, { kind: "bullet", text: "Who · What" }, { kind: "bullet", text: "Rahul · Lights" },
  ]);
});
