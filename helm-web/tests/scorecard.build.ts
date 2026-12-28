// Turns the saved test results into the numbers on the Scorecard page.
// Run: node tests/scorecard.build.ts
import { readFileSync, writeFileSync } from "node:fs";
const DATA = new URL("../../verifier/data/", import.meta.url);
const read = (f: string) => JSON.parse(readFileSync(new URL(f, DATA), "utf8"));
const [test, notes] = [read("results-test.json"), read("results-extraction.json")];
const real = JSON.parse(readFileSync(new URL("./real-meetings.json", import.meta.url), "utf8"));
const found = real.tasks.filter((t: { helm_wrote: string | null }) => t.helm_wrote);
const named = found.filter((t: { right_person: boolean | null }) => t.right_person !== null);
const v = test.report["rules + deepseek"];
const same = (name: string) => test.headline[name];
const names = { rules: "rules", before: "helm (rules + enkrypt)", verifier: "rules + deepseek" };
const right = same("rules").false_alarms.of;
writeFileSync(new URL("../lib/scorecard.json", import.meta.url), JSON.stringify({
  measured: test.at,
  checking: {
    meetings: test.meetings,
    verifier: { mistakes: v.mistakes, false_alarms: v.false_alarms, by_mistake: v.by_mistake, by_language: v.by_language },
    same: {
      items: same("rules").mistakes.of + right, meetings: test.shared_meetings, right,
      rules: same(names.rules).mistakes, before: same(names.before).mistakes, verifier: same(names.verifier).mistakes,
      false_alarms: { rules: same(names.rules).false_alarms.caught, before: same(names.before).false_alarms.caught, verifier: same(names.verifier).false_alarms.caught },
    },
  },
  notes,
  real: { meetings: real.meetings, tasks: real.tasks.length, found: found.length, named: named.length, right_person: named.filter((t: { right_person: boolean }) => t.right_person).length },
}, null, 2) + "\n");
