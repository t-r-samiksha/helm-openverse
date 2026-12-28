"use client";

import { useState } from "react";
import { ShieldCheck, ShieldX } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";
import { MAX_CLAIM, SAMPLES } from "@/lib/challenge";
import type { Verdict } from "@/lib/verifier";

type Result = {
  verdict: Verdict; source: "live" | "saved"; trust_score: number; review_state: string;
  amount: { status: string; detail: string } | null;
};

const HEADLINE: Record<string, string> = {
  supported: "Helm agrees with this one",
  wrong_owner: "Caught: wrong person",
  wrong_deadline: "Caught: wrong deadline",
  wrong_amount: "Caught: wrong amount",
  not_agreed: "Caught: nobody agreed to this",
  invented: "Caught: this never happened",
};

export default function ChallengePage() {
  const [sample, setSample] = useState(SAMPLES[0]);
  const [text, setText] = useState(SAMPLES[0].truth);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  function edit(next: string) {
    setText(next);
    setResult(null);
    setError(null);
  }
  function pick(id: string) {
    const s = SAMPLES.find((x) => x.id === id)!;
    setSample(s);
    edit(s.truth);
  }
  async function check(e?: React.FormEvent) {
    e?.preventDefault();
    setChecking(true);
    setResult(null);
    setError(null);
    try {
      const res = await apiFetch("/api/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sample: sample.id, text }),
      });
      const data = await res.json().catch(() => ({ error: "Helm took too long. Please try again." }));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setChecking(false);
    }
  }

  const ok = result?.verdict.verdict === "supported" && result.review_state === "auto";
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-6">
      <h1 className="font-display text-2xl font-semibold text-white">Try to fool Helm</h1>
      <p className="mt-1 max-w-2xl text-sm text-slate-400">
        We start with a true task. Change the person, the date or the money, then see if Helm notices.
      </p>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Sample meeting">
        {SAMPLES.map((s) => (
          <button
            key={s.id}
            onClick={() => pick(s.id)}
            disabled={checking}
            aria-pressed={s.id === sample.id}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
              s.id === sample.id ? "border-blue-500 bg-blue-950 text-white" : "border-slate-700 text-slate-300 hover:bg-slate-800"
            }`}
          >
            {s.name} <span className="text-slate-400">· {s.language}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section aria-label="Meeting" className="rounded-xl border border-slate-800 bg-slate-950 p-5">
          <h2 className="mb-3 text-sm font-medium text-slate-300">What was said</h2>
          <ol className="space-y-2.5">
            {sample.transcript.split("\n").map((l) => {
              const [, at, who, said] = l.match(/^\[([^\]]*)\] ([^:]+): (.*)$/)!;
              return (
                <li key={at} className="grid grid-cols-[3rem_1fr] gap-2 text-sm leading-relaxed">
                  <span className="pt-0.5 font-mono text-xs text-slate-500">{at}</span>
                  <span className="text-slate-300">
                    <span className="font-medium text-white">{who}</span> {said}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        <div>
          <form onSubmit={check} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <label htmlFor="claim" className="mb-2 block text-sm font-medium text-slate-300">
              What the notes say
            </label>
            <textarea
              id="claim"
              value={text}
              maxLength={MAX_CLAIM}
              rows={3}
              disabled={checking}
              onChange={(e) => edit(e.target.value)}
              className="w-full resize-none rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-base leading-relaxed text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {sample.tricks.map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => edit(t.text)}
                  disabled={checking}
                  className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:border-slate-500 hover:text-white"
                >
                  {t.label}
                </button>
              ))}
              {text !== sample.truth && (
                <button type="button" onClick={() => edit(sample.truth)} disabled={checking} className="px-2 py-1 text-xs text-blue-300 hover:underline">
                  Put it back
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={checking || !text.trim()}
              className="mt-4 w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {checking ? "Reading the meeting…" : "Check it"}
            </button>
          </form>

          <div aria-live="polite" className="mt-4">
            {error && <p className="rounded-xl border border-amber-800 bg-amber-950 px-4 py-3 text-sm text-amber-200">{error}</p>}
            {result && (
              <section className={`rounded-xl border p-5 ${ok ? "border-emerald-800 bg-emerald-950" : "border-red-800 bg-red-950"}`}>
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-white">
                  {ok ? <ShieldCheck size={20} className="text-emerald-300" aria-hidden /> : <ShieldX size={20} className="text-red-300" aria-hidden />}
                  {!ok && result.verdict.verdict === "supported" ? "Caught: this needs a person to check" : HEADLINE[result.verdict.verdict]}
                </h2>
                {result.verdict.why && <p className="mt-2 text-sm text-slate-200">{result.verdict.why}</p>}
                {result.amount?.status === "fail" && <p className="mt-2 text-sm text-slate-200">{result.amount.detail}</p>}
                {result.verdict.fix && (
                  <p className="mt-3 border-t border-red-800 pt-3 text-sm text-slate-300">
                    What the meeting supports: <span className="text-white">{result.verdict.fix}</span>
                  </p>
                )}
                <p className="mt-3 text-xs text-slate-400">
                  {ok
                    ? "It would go straight to the task list. If it's actually wrong, you fooled Helm. Well played."
                    : result.review_state === "quarantined"
                      ? "Helm would hold this back and keep it out of search."
                      : "Helm would send this to the team lead with the correction."}
                  {result.source === "saved" && " This is a saved result, because the live check is busy."}
                </p>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
