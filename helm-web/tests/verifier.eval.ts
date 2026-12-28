// How many of an AI note-taker's mistakes does each checker catch?
// Every checker judges the same items, with the same labels.
//
//   node --env-file=.env.local tests/verifier.eval.ts dev groq            (free)
//   node --env-file=.env.local tests/verifier.eval.ts test helm groq ...  (helm = rules + Enkrypt)
//
// Replies are saved in verifier/data/replies-*.jsonl, so a rerun never pays twice.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { applyEvidence, checkEvidence, quoteWindow } from "../lib/evidence.ts";
import { enkryptTrust } from "./enkrypt.ts";
import { readVerdicts, verifierPrompt, type Verdict } from "../lib/verifier.ts";

type Claim = { text: string; owner: string | null; deadline: string | null; quote: string; label: string; fix: string | null };
type Meeting = { id: string; language: string; title: string; transcript: string; claims: Claim[] };

const [set, ...wanted] = process.argv.slice(2);
const DATA = new URL("../../verifier/data/", import.meta.url);
const lines = (f: string) => (existsSync(new URL(f, DATA)) ? readFileSync(new URL(f, DATA), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const meetings: Meeting[] = lines(`${set}_meetings.jsonl`);

const TOTAL_LIMIT = 5; // credits, shared with verifier/common.py
const RUN_LIMIT = 0.3;
let spent = 0;
const before = lines("ledger.jsonl").reduce((s, r) => s + r.credits, 0);

type Model = { url: string; key: string; model: string; price: [number, number]; gap: number; extra?: object };
const ADAPTION = { url: "https://api.prod.adaptionlabs.ai/api/v1/chat/completions", key: "ADAPTION_API_KEY", gap: 4000 };
const MODELS: Record<string, Model> = {
  groq: { url: "https://api.groq.com/openai/v1/chat/completions", key: "GROQ_API_KEY", model: "openai/gpt-oss-120b", price: [0, 0], gap: 20_000, extra: { reasoning_effort: "medium" } },
  qwen: { url: "https://api.groq.com/openai/v1/chat/completions", key: "GROQ_API_KEY", model: "qwen/qwen3.8-27b", price: [0, 0], gap: 20_000, extra: { reasoning_format: "hidden" } },
  deepseek: { ...ADAPTION, model: "deepseek-v4.1-flash-1017", price: [0.3, 1.2] },
  glm: { ...ADAPTION, model: "glm-5.3-flash", price: [0.15, 0.5] },
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function ask(m: Model, system: string, prompt: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    if (m.price[1] && (spent >= RUN_LIMIT || before + spent >= TOTAL_LIMIT)) throw new Error("credit limit reached");
    const res = await fetch(m.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env[m.key]}` },
      body: JSON.stringify({ model: m.model, temperature: 0, max_tokens: 6000, messages: [{ role: "system", content: system }, { role: "user", content: prompt }], ...m.extra }),
    });
    if (res.ok) {
      const r = await res.json();
      const credits = (r.usage.prompt_tokens * m.price[0] + r.usage.completion_tokens * m.price[1]) / 1e6;
      spent += credits;
      if (credits) appendFileSync(new URL("ledger.jsonl", DATA), JSON.stringify({ at: new Date().toISOString(), job: `eval ${set}`, model: m.model, in: r.usage.prompt_tokens, out: r.usage.completion_tokens, credits: +credits.toFixed(6) }) + "\n");
      return r.choices[0].message.content ?? "";
    }
    const body = (await res.text()).slice(0, 300);
    if ((res.status !== 429 && res.status < 500) || attempt >= 5 || /per day|\(TPD\)|\(RPD\)/i.test(body)) throw new Error(`${res.status} ${body}`);
    await sleep(Number(res.headers.get("retry-after")) * 1000 || 10_000 * (attempt + 1));
  }
}

const evidenceOf = (m: Meeting, c: Claim) => checkEvidence({ text: c.text, owner: c.owner, deadline_raw: c.deadline, source_quote: c.quote, transcript: m.transcript });

// answers.get(checker)[meeting][item]: true = would be filed without a person looking
const answers = new Map<string, (boolean | null)[][]>();
const verdicts = new Map<string, (Verdict | null)[][]>();
answers.set("rules", meetings.map((m) => m.claims.map((c) => applyEvidence(0.9, evidenceOf(m, c)).review_state === "auto")));

async function runEnkrypt() {
  const file = `replies-enkrypt.jsonl`;
  const have = new Map(lines(file).map((r) => [r.key, r.base as number]));
  // About 13 calls per meeting: stay well inside the Enkrypt allowance the live app needs.
  const todo = meetings.slice(0, 20).flatMap((m) => m.claims.map((c) => ({ m, c, key: `${m.id}|${c.text}` }))).filter((x) => !have.has(x.key));
  // One at a time: Enkrypt's per-minute limit is low.
  let failures = 0;
  for (const x of todo) {
    const context = quoteWindow(x.m.transcript, x.c.quote, 0) ?? x.m.transcript;
    try {
      const { base } = await enkryptTrust(context, x.c.text, x.m.title);
      have.set(x.key, base);
      appendFileSync(new URL(file, DATA), JSON.stringify({ key: x.key, base }) + "\n");
      await sleep(5000);
    } catch (e) {
      console.log("enkrypt:", String(e).slice(0, 160));
      if (++failures === 5) break;
      await sleep(60_000);
    }
  }
  const base = (m: Meeting, c: Claim) => have.get(`${m.id}|${c.text}`);
  answers.set("enkrypt", meetings.map((m) => m.claims.map((c) => (base(m, c) === undefined ? null : base(m, c)! >= 0.85))));
  answers.set("helm (rules + enkrypt)", meetings.map((m) => m.claims.map((c) => (base(m, c) === undefined ? null : applyEvidence(base(m, c)!, evidenceOf(m, c)).review_state === "auto"))));
}

async function runModel(name: string) {
  const model = MODELS[name];
  const file = `replies-${name}.jsonl`;
  const have = new Map(lines(file).map((r) => [r.key, r.reply as string]));
  const out: (Verdict | null)[][] = meetings.map((m) => m.claims.map(() => null));
  const jobs = meetings.map((m, i) => {
    const p = verifierPrompt(m.transcript, m.claims);
    return { i, p, key: createHash("sha1").update(model.model + p.system + p.prompt).digest("hex") };
  });
  let stop = false;
  const running: Promise<void>[] = [];
  for (const j of jobs) {
    if (stop) break;
    if (!have.has(j.key)) {
      running.push((async () => {
        try {
          let reply = await ask(model, j.p.system, j.p.prompt);
          // Same as production: one more try if the reply can't be read.
          if (readVerdicts(reply, meetings[j.i].claims.length).some((v) => !v)) reply = await ask(model, j.p.system, j.p.prompt);
          have.set(j.key, reply);
          appendFileSync(new URL(file, DATA), JSON.stringify({ key: j.key, reply }) + "\n");
        } catch (e) {
          console.log(`${name}:`, String(e).slice(0, 200));
          stop = true;
        }
      })());
      await sleep(model.gap);
    }
  }
  await Promise.all(running);
  for (const j of jobs) if (have.has(j.key)) out[j.i] = readVerdicts(have.get(j.key)!, meetings[j.i].claims.length);
  verdicts.set(name, out);
  answers.set(name, out.map((r) => r.map((v) => (v ? v.verdict === "supported" : null))));
  // How it would run in Helm: filed only if the rules agree too.
  const rules = answers.get("rules")!;
  answers.set(`rules + ${name}`, out.map((r, i) => r.map((v, k) => (v ? v.verdict === "supported" && rules[i][k] : null))));
}

await Promise.all(wanted.map((w) => (w === "helm" ? runEnkrypt() : runModel(w))));

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : null);
const all = meetings.flatMap((m, i) => m.claims.map((c, k) => ({ ...c, language: m.language, i, k })));
const report: Record<string, unknown> = {};
for (const [name, a] of answers) {
  const rows = all.map((c) => ({ ...c, filed: a[c.i][c.k] })).filter((c) => c.filed !== null);
  const bad = rows.filter((c) => c.label !== "supported");
  const good = rows.filter((c) => c.label === "supported");
  const caught = (r: typeof rows) => ({ caught: r.filter((c) => !c.filed).length, of: r.length });
  const group = (key: "label" | "language", from: typeof rows) =>
    Object.fromEntries([...new Set(from.map((c) => c[key]))].sort().map((g) => [g, caught(from.filter((c) => c[key] === g))]));
  report[name] = { judged: rows.length, unanswered: all.length - rows.length, mistakes: caught(bad), false_alarms: caught(good), by_mistake: group("label", bad), by_language: group("language", bad) };
  const v = verdicts.get(name)?.flat();
  console.log(`\n${name}: catches ${pct(caught(bad).caught, bad.length)}% of ${bad.length} mistakes; doubts ${pct(caught(good).caught, good.length)}% of ${good.length} right items` +
    (rows.length < all.length ? ` (${all.length - rows.length} unanswered)` : ""));
  console.log("  " + Object.entries(group("label", bad)).map(([g, r]) => `${g} ${r.caught}/${r.of}`).join("  "));
  if (v) console.log("  names the exact mistake:", pct(all.filter((c, n) => c.label !== "supported" && v[n]?.verdict === c.label).length, bad.length) + "%");
}
// The headline comparison: only items every checker answered.
const shared = all.filter((c) => [...answers.values()].every((a) => a[c.i][c.k] !== null));
const headline = Object.fromEntries([...answers].map(([name, a]) => {
  const count = (right: boolean) => {
    const r = shared.filter((c) => (c.label === "supported") === right);
    return { caught: r.filter((c) => !a[c.i][c.k]).length, of: r.length };
  };
  return [name, { mistakes: count(false), false_alarms: count(true) }];
}));
console.log("\nSame items for everyone:");
for (const [n, h] of Object.entries(headline)) console.log(`  ${n}: caught ${h.mistakes.caught}/${h.mistakes.of}, false alarms ${h.false_alarms.caught}/${h.false_alarms.of}`);
if (process.env.SHOW) {
  const v = verdicts.get(process.env.SHOW)!;
  for (const c of all) {
    const got = v[c.i][c.k];
    if (got && (got.verdict === "supported") !== (c.label === "supported"))
      console.log(`\n${meetings[c.i].id} should be ${c.label}, said ${got.verdict} (${got.why})\n  item: ${c.text}\n  quote: ${c.quote}${c.fix ? `\n  truth: ${c.fix}` : ""}`);
  }
}
if (!process.env.DRY) writeFileSync(new URL(`results-${set}.json`, DATA), JSON.stringify({ set, at: new Date().toISOString().slice(0, 10), meetings: meetings.length, items: all.length, shared_meetings: new Set(shared.map((c) => c.i)).size, headline, report }, null, 1));
console.log(`\nspent ${spent.toFixed(4)} credits; ${(before + spent).toFixed(3)} so far in total`);
