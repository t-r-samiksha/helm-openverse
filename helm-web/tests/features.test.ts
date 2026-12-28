import test from "node:test";
import assert from "node:assert/strict";
import { detectLanguage, languageOf } from "../lib/language.ts";
import { buildOpener, openerText, type OpenerItem } from "../lib/opener.ts";
import { SAMPLES, speakersOf } from "../lib/challenge.ts";
import { checkEvidence } from "../lib/evidence.ts";

test("language comes from the owner's own lines", () => {
  for (const s of SAMPLES) assert.equal(detectLanguage(s.transcript.replace(/^\[[^\]]*\] [^:]+: /gm, "")), s.language);
  assert.equal(detectLanguage("We moved the main event to the main auditorium, so book it by Friday."), "English");
  assert.equal(detectLanguage("Come on yaar, we need the slides by Friday or we are done."), "English");
  const t = "[00:01] Rahul Verma: Main kal tak bhej dunga, theek hai.\n[00:05] Asha: I'll send the slides tomorrow.\n[00:07] Ravi: Naan naalaikku mudichiduren, seri";
  assert.equal(languageOf("Rahul", t), "Hinglish");
  assert.equal(languageOf("Asha", t), "English");
  assert.equal(languageOf("Ravi", t), "Tanglish");
  assert.equal(languageOf("Nobody", t), "English");
  assert.equal(languageOf(null, null), "English");
});

const item = (id: string, x: Partial<OpenerItem> = {}): OpenerItem => ({
  id, text: `Task ${id}.`, type: "action_item", owner: "A", status: "open", review_state: "auto", deadline_iso: null, depends_on: null, meeting_id: "m2", project_id: "p", ...x,
});
const meetings = [{ id: "m1", title: "Old", date: "2026-12-01", project_id: "p" }, { id: "m2", title: "New", date: "2026-12-20", project_id: "p" }];

test("opener sorts promises by what needs attention", () => {
  const o = buildOpener(
    [
      item("late", { deadline_iso: "2026-12-25", meeting_id: "m1" }), item("today", { deadline_iso: "2026-12-28" }), item("none"),
      item("stuck", { status: "blocked", depends_on: ["late", "fin"] }), item("fin", { status: "done" }), item("oldfin", { status: "done", meeting_id: "m1" }),
      item("doubt", { review_state: "pending_review" }), item("other", { project_id: "q" }), item("dec", { type: "decision" }),
    ],
    meetings, [{ item_a_id: "x", item_b_id: "dec", description: "Venue moved." }], "2026-12-28")!;
  assert.deepEqual(o.overdue.map((l) => [l.id, l.note]), [["late", "3 days late"]]);
  assert.deepEqual(o.blocked.map((l) => l.note), ["waiting for: Task late"]);
  assert.deepEqual(o.open.map((l) => [l.id, l.note]), [["today", "due today"], ["none", "no deadline"]]);
  assert.deepEqual(o.done.map((l) => l.id), ["fin"]);
  assert.equal(o.toReview, 1);
  assert.match(openerText(o), /\*Late\*\n- Task late\. \(3 days late\)[\s\S]*Venue moved/);
  assert.equal(buildOpener([], [], [], "2026-12-28"), null);
});

test("challenge samples are consistent", () => {
  for (const s of SAMPLES) {
    const owner = speakersOf(s.transcript).find((n) => s.truth.includes(n));
    const checks = checkEvidence({ text: s.truth, owner, source_quote: s.quote, transcript: s.transcript });
    assert.deepEqual(checks.filter((c) => c.status !== "pass"), [], s.id);
  }
});
