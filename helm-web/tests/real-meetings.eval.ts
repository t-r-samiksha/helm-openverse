// Helm's notes next to the action lists people wrote for real meetings.
// Needs verifier/real_meetings.py first. Marks are kept in real-meetings.json.
//
//   node --env-file=.env.local tests/real-meetings.eval.ts
import { readFileSync } from "node:fs";
import { adaptionChat } from "../lib/adaption.ts";
import { EXTRACTION_INSTRUCTIONS } from "../lib/mastra/agents/extraction-agent.ts";
import { readItems } from "../lib/read-items.ts";
import { askVerifier } from "../lib/verifier.ts";

type Meeting = { id: string; transcript: string; actions: string[]; words: number };
type Item = { type: string; text: string; owner?: string; deadline?: { raw?: string }; source_quote?: string };
const all: Meeting[] = JSON.parse(readFileSync(new URL("../../verifier/data/ami-meetings.json", import.meta.url), "utf8"));
const meetings = all.filter((m) => m.actions.length >= 2).sort((a, b) => a.words - b.words).slice(16, 24);

for (const m of meetings) {
  const reply = await adaptionChat(
    process.env.NOTES_MODEL || "qwen4-35b-a3b",
    [{ role: "system", content: EXTRACTION_INSTRUCTIONS }, { role: "user", content: m.transcript }],
    { maxTokens: 16_000, timeoutMs: 90_000 }
  );
  const items = readItems(reply) as Item[];
  const verdicts = await askVerifier(m.transcript, items.map((i) => ({ text: i.text, owner: i.owner, deadline: i.deadline?.raw, quote: i.source_quote })));
  console.log(`\n${m.id}\nPeople wrote:\n${m.actions.map((a) => `  ${a}`).join("\n")}\nHelm wrote:`);
  items.forEach((i, k) => console.log(`  [${i.type}] ${i.text} | ${i.owner ?? "-"} | ${verdicts[k]?.verdict ?? "unchecked"}`));
}
