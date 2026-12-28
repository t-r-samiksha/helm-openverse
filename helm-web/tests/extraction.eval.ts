// How well does Helm take notes? Compares its real extraction with a list of
// what each meeting agreed, then lets Helm Verifier check the result.
//
//   node --env-file=.env.local tests/extraction.eval.ts 15
//
// Replies are saved, so a rerun is free.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolveDeadline } from "../lib/deadline.ts";
import { applyEvidence, checkEvidence } from "../lib/evidence.ts";
import { EXTRACTION_INSTRUCTIONS } from "../lib/mastra/agents/extraction-agent.ts";
import { askVerifier, capTrust, type Verdict } from "../lib/verifier.ts";

type Gold = { type: string; text: string; owner: string | null; deadline: string | null; quote: string };
type Got = { type: string; text: string; owner?: string | null; deadline?: { raw?: string } | null; source_quote?: string };
const DATA = new URL("../../verifier/data/", import.meta.url);
const lines = (f: string) => (existsSync(new URL(f, DATA)) ? readFileSync(new URL(f, DATA), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const wanted = new Set(lines("test_meetings.jsonl").slice(0, Number(process.argv[2] ?? 15)).map((m) => m.id));
const meetings: { id: string; language: string; transcript: string; items: Gold[] }[] = lines("audited.jsonl").filter((m) => wanted.has(m.id));
const saved = new Map<string, { items: Got[]; verdicts: (Verdict | null)[] }>(lines("extractions.jsonl").map((r) => [r.id, r]));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function extract(transcript: string): Promise<Got[]> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({ model: "openai/gpt-oss-120b", messages: [{ role: "system", content: EXTRACTION_INSTRUCTIONS }, { role: "user", content: transcript }] }),
    });
    if (res.ok) {
      const t: string = (await res.json()).choices[0].message.content;
      return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)).items;
    }
    const body = await res.text();
    if (attempt > 4 || /per day|TPD/i.test(body)) throw new Error(body.slice(0, 200));
    await sleep((Number(res.headers.get("retry-after")) || 20) * 1000);
  }
}

const words = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2));
const overlap = (a: string, b: string) => {
  const [x, y] = [words(a), words(b)];
  return x.size && y.size ? [...x].filter((w) => y.has(w)).length / Math.min(x.size, y.size) : 0;
};
const flat = (s: string) => ` ${(s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).join(" ")} `;
const lineOf = (t: string, quote: string) => t.split("\n").findIndex((l) => flat(l).includes(flat(quote)));

const total = { agreed: 0, found: 0, owners: 0, owner_right: 0, deadlines: 0, deadline_right: 0, written: 0, passed: 0, unchecked: 0 };
for (const m of meetings) {
  let r = saved.get(m.id);
  if (!r) {
    const items = await extract(m.transcript);
    const verdicts = await askVerifier(m.transcript, items.map((i) => ({ text: i.text, owner: i.owner, deadline: i.deadline?.raw, quote: i.source_quote })));
    r = { items, verdicts };
    appendFileSync(new URL("extractions.jsonl", DATA), JSON.stringify({ id: m.id, ...r }) + "\n");
    await sleep(15_000);
  }
  const free = new Set(r.items.keys());
  for (const g of m.items) {
    total.agreed++;
    const at = lineOf(m.transcript, g.quote);
    let best = -1, score = 0.45;
    for (const k of free) {
      const near = Math.abs(lineOf(m.transcript, r.items[k].source_quote ?? "") - at) <= 1;
      const s = overlap(g.text, r.items[k].text) + (near ? 0.25 : 0);
      if (s > score) [best, score] = [k, s];
    }
    if (best < 0) { console.log(`missed (${m.id}): ${g.text}`); continue; }
    free.delete(best);
    total.found++;
    const got = r.items[best];
    if (g.owner) {
      total.owners++;
      if (got.owner?.toLowerCase().includes(g.owner.toLowerCase())) total.owner_right++;
      else console.log(`owner (${m.id}): ${g.text} -> ${got.owner}`);
    }
    if (g.deadline) {
      total.deadlines++;
      const raw = got.deadline?.raw ?? "";
      const day = (d: string) => resolveDeadline(d, "2026-12-28");
      if (raw && (flat(raw).includes(flat(g.deadline)) || flat(g.deadline).includes(flat(raw)) || (day(raw) && day(raw) === day(g.deadline)))) total.deadline_right++;
      else console.log(`deadline (${m.id}): ${g.text} [${g.deadline}] -> ${raw || "none"}`);
    }
  }
  r.items.forEach((i, k) => {
    const v = r.verdicts[k];
    total.written++;
    if (!v) total.unchecked++;
    const checks = checkEvidence({ text: i.text, owner: i.owner, deadline_raw: i.deadline?.raw, source_quote: i.source_quote, transcript: m.transcript });
    if (applyEvidence(capTrust(0.9, v), checks).review_state === "auto") total.passed++;
    else console.log(`flagged (${m.id}) ${v?.verdict}: ${i.text} | ${v?.why ?? checks.find((c) => c.status !== "pass")?.detail}`);
  });
}
console.log(meetings.length, "meetings", total);
writeFileSync(new URL("results-extraction.json", DATA), JSON.stringify({ at: new Date().toISOString().slice(0, 10), meetings: meetings.length, ...total }, null, 1));
