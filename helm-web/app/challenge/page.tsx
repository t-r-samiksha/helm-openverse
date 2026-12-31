"use client";

import { useState } from "react";
import { ShieldCheck, ShieldX } from "lucide-react";
import { Avatar, btn, field, Page, Problem } from "../components/ui";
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
    <Page wide title="Try to fool Helm" intro="This task is true. Change the person, the date or the money, and see if Helm notices.">
      <div className="inline-flex flex-wrap rounded-3xl bg-panel p-1" role="group" aria-label="Sample meeting">
        {SAMPLES.map((s) => (
          <button key={s.id} onClick={() => pick(s.id)} disabled={checking} aria-pressed={s.id === sample.id}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${s.id === sample.id ? "bg-page text-ink shadow-sm" : "text-soft hover:text-ink"}`}>
            {s.name} <span className="font-normal">in {s.language}</span>
          </button>
        ))}
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.1fr_1fr]">
        <section className="order-2 lg:order-1">
          <h2 className="text-lg font-semibold text-ink">What was said</h2>
          <ol className="mt-3 space-y-4 rounded-2xl bg-panel p-5 md:p-6">
            {sample.transcript.split("\n").map((l) => {
              const [, at, who, said] = l.match(/^\[([^\]]*)\] ([^:]+): (.*)$/)!;
              return (
                <li key={at} className="flex gap-3">
                  <Avatar name={who} size={28} />
                  <p className="min-w-0 text-ink"><span className="block text-sm"><span className="font-semibold">{who}</span> <span className="text-soft">{at}</span></span>{said}</p>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="order-1 lg:order-2">
          <form onSubmit={check}>
            <label htmlFor="claim" className="text-lg font-semibold text-ink">What the notes say</label>
            <textarea id="claim" value={text} maxLength={MAX_CLAIM} rows={3} disabled={checking} onChange={(e) => edit(e.target.value)} className={`${field} mt-3 resize-none rounded-2xl px-5 py-4 text-xl leading-snug font-semibold`} />
            <p className="mt-4 text-sm text-soft">Write your own mistake, or use one of ours:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {sample.tricks.map((t) => <button key={t.label} type="button" onClick={() => edit(t.text)} disabled={checking} className={`${btn.second} px-3.5 py-1.5`}>{t.label}</button>)}
              {text !== sample.truth && <button type="button" onClick={() => edit(sample.truth)} disabled={checking} className={`${btn.quiet} px-3.5 py-1.5`}>Put it back</button>}
            </div>
            <button disabled={checking || !text.trim()} className={`${btn.primary} mt-5 w-full py-3 text-base`}>{checking ? "Reading the meeting..." : "Check it"}</button>
          </form>

          <div aria-live="polite" className="mt-5">
            {error && <Problem>{error}</Problem>}
            {result && (
              <section className={`rounded-2xl p-6 ${ok ? "bg-ok-tint" : "bg-bad-tint"}`}>
                <h2 className="flex items-center gap-2.5 text-2xl font-semibold text-ink">
                  {ok ? <ShieldCheck size={26} className="shrink-0 text-ok" aria-hidden /> : <ShieldX size={26} className="shrink-0 text-bad" aria-hidden />}
                  {!ok && result.verdict.verdict === "supported" ? "Caught: this needs a person to check" : HEADLINE[result.verdict.verdict]}
                </h2>
                {result.verdict.why && <p className="mt-3 text-lg leading-snug text-ink">{result.verdict.why}</p>}
                {result.amount?.status === "fail" && <p className="mt-2 text-ink">{result.amount.detail}</p>}
                {result.verdict.fix && <p className="mt-4 rounded-xl bg-page px-4 py-3 text-ink"><span className="block text-sm text-soft">What the meeting supports</span>{result.verdict.fix}</p>}
                <p className="mt-4 text-sm text-ink-2">
                  {ok
                    ? "It would go straight to the board. If it's actually wrong, you fooled Helm. Well played."
                    : result.review_state === "quarantined" ? "Helm would hold this back, away from the team." : "Helm would ask the team lead, with the correction ready."}
                  {result.source === "saved" && " This is a saved result, because the live check is busy."}
                </p>
              </section>
            )}
          </div>
        </div>
      </div>
    </Page>
  );
}
