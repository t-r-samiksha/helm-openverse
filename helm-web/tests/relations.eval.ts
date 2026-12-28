// Live check of the contradiction judge (free Groq calls, no database).
// Run: node --env-file=.env.local tests/relations.eval.ts
import { judgeRelations } from "../lib/relations.ts";
const d = (id: string, text: string) => ({ id, type: "decision", text });
// [old, new, expected conflict?]
const CASES: [string, string, boolean][] = [
  ["The fest will be held in the main auditorium", "We will hold the fest at the open-air theatre", true],
  ["Use React Native for the mobile app", "The team is switching to Flutter for the mobile app", true],
  ["The registration fee is ₹200 per head", "Registration will cost ₹350 each", true],
  ["Submission is on 10 January", "Submission stays on 10 January, and Priya will upload the file", false],
  ["Book Hall A for the workshop", "Book Hall A for the workshop from 2 pm", false],
  ["Use Postgres for the main database", "Use Redis for caching sessions", false],
  ["Rahul leads the sponsorship team", "Ananya leads the design team", false],
  ["Entry to the concert is free for all students", "Charge every student ₹100 for the concert", true],
  ["Food stalls will be outside the gate", "Food stalls outside the gate will close at 9 pm", false],
  ["Meetings are on Google Meet", "Weekly calls now happen on Discord instead of Google Meet", true],
];
let right = 0;
for (let i = 0; i < CASES.length; i += 5) {
  // Five new and five old decisions together, as in a real meeting.
  const set = CASES.slice(i, i + 5);
  const r = await judgeRelations(set.map((c, k) => d(`n${k}`, c[1])), set.map((c, k) => d(`o${k}`, c[0])));
  set.forEach((c, k) => {
    const hit = r.conflicts.find((x) => x.new_id === `n${k}` && x.old_id === `o${k}`);
    const ok = !!hit === c[2];
    right += +ok;
    console.log(ok ? "ok  " : "FAIL", c[1], "->", hit ? `${hit.kind}: ${hit.reason}` : "no conflict");
  });
  const cross = r.conflicts.filter((x) => x.new_id.slice(1) !== x.old_id.slice(1));
  if (cross.length) console.log("FAIL cross-topic conflicts:", JSON.stringify(cross));
  right -= cross.length;
}
console.log(`${right}/${CASES.length}`);
