import test from "node:test";
import assert from "node:assert/strict";
import { resolveDeadline } from "../lib/deadline.ts";
import { findAmounts, unsupportedAmounts } from "../lib/money.ts";
import { applyEvidence, checkEvidence } from "../lib/evidence.ts";

const MON = "2026-12-28"; // a Monday
const D: [string, string | null, string?][] = [
  ["by Friday", "2027-01-01"], ["this Friday", "2027-01-01"], ["next Friday", "2027-01-08"],
  ["Monday", "2027-01-04"], ["tomorrow", "2026-12-29"], ["day after tomorrow", "2026-12-30"],
  ["EOD", "2026-12-28"], ["in 3 days", "2026-12-31"], ["within two weeks", "2027-01-11"],
  ["end of this week", "2027-01-01"], ["next week", "2027-01-08"], ["end of the month", "2026-12-31"],
  ["January 6th, 2027", "2027-01-06"], ["15th Jan", "2027-01-15"], ["5 January", "2027-01-05"],
  ["Dec 26", "2026-12-26"], ["26 December 2026", "2026-12-26"], ["10/01/2027", "2027-01-10"], ["by the 5th", "2027-01-05"],
  ["kal tak", "2026-12-29"], ["parso", "2026-12-30"], ["shukravar tak", "2027-01-01"], ["do din mein", "2026-12-30"],
  ["agle hafte", "2027-01-08"], ["naalaikku", "2026-12-29"], ["velli kizhamai", "2027-01-01"],
  ["before the demo", null], ["soon", null], ["once the API is up", null], ["", null], ["31 February", null],
  ["in a month", "2027-02-28", "2027-01-31"], ["Friday", "2027-01-08", "2027-01-01"],
  // 28 Dec 20:00 UTC is already the 29th in India
  ["tomorrow", "2026-12-30", "2026-12-28T20:00:00Z"],
];
for (const [raw, want, ref] of D) test(`deadline "${raw}" -> ${want}`, () => assert.equal(resolveDeadline(raw, ref ?? MON), want));

const M: [string, number[]][] = [
  ["₹5,000", [5000]], ["Rs. 1,50,000 budget", [150000]], ["we have 50k left", [50000]], ["2 lakh sponsorship", [200000]],
  ["1.5 crore", [15000000]], ["fifty thousand rupees", [50000]], ["twenty five thousand", [25000]], ["do lakh rupaye", [200000]],
  ["pachaas hazaar", [50000]], ["500/-", [500]], ["₹500 per head", [500]], ["five hundred rupees", [500]],
  ["50 people on Friday 5", []], ["do it by 5", []], ["a task for one person", []], ["2 l water", []], ["$300", [300]], ["", []],
];
for (const [t, want] of M) test(`money "${t}"`, () => assert.deepEqual(findAmounts(t).map((a) => a.value), want));
test("same amount, different wording", () => assert.equal(unsupportedAmounts("Budget is ₹50,000", "haan pachaas hazaar done").length, 0));
test("ten times bigger is caught", () => assert.equal(unsupportedAmounts("Budget is ₹50,000", "five thousand rupees").length, 1));
test("rupees are not dollars", () => assert.equal(unsupportedAmounts("$500", "₹500").length, 1));

const T = `[00:01] Priya: Sound vendor ka kya hua?
[00:05] Rahul: I'll confirm the sound vendor by Friday, budget five thousand rupees.
[00:12] Ananya: I can't finalise the stage plan until then.`;
const base = { text: "Rahul will confirm the sound vendor for ₹5,000", owner: "Rahul", deadline_raw: "Friday", source_quote: "I'll confirm the sound vendor by Friday", transcript: T };
const st = (o: object) => applyEvidence(0.9, checkEvidence({ ...base, ...o })).review_state;
test("true item stays auto", () => assert.equal(st({}), "auto"));
test("invented amount is quarantined", () => assert.equal(st({ text: "Rahul will confirm the vendor for ₹50,000" }), "quarantined"));
test("stranger as owner needs review", () => assert.equal(st({ owner: "Vikram" }), "pending_review"));
test("fake quote needs review", () => assert.equal(st({ source_quote: "we signed the venue contract yesterday evening" }), "pending_review"));
test("rules never raise trust", () => assert.equal(applyEvidence(0, checkEvidence(base)).review_state, "quarantined"));
test("Hindi and Tamil script quotes match", () => {
  for (const q of ["मैं कल तक कर दूँगा", "நான் நாளைக்கு முடிக்கிறேன்"])
    assert.equal(checkEvidence({ text: "x", source_quote: q, transcript: `[00:01] Rahul: ${q}` })[0].status, "pass");
});
