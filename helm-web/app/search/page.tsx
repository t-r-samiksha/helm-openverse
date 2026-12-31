"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";
import { btn, Page, Problem, Said, Who } from "../components/ui";

type Result = { text: string; type: string; owner: string; meeting_title: string; source_quote: string; trust_score: number };
const TRY = ["What did we decide about the budget?", "Who is waiting for something?", "What changed since the last meeting?"];

export default function SearchPage() {
  return <Suspense><Ask /></Suspense>;
}

function Ask() {
  const asked = useSearchParams().get("q") ?? "";
  const [question, setQuestion] = useState(asked);
  const [shown, setShown] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const run = useCallback(async (q: string) => {
    if (!q.trim()) return;
    const id = ++latest.current;
    setQuestion(q);
    setShown(q);
    setLoading(true);
    setError("");
    setAnswer(null);
    setResults(null);
    try {
      const res = await apiFetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: q, mode: "ask" }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (id !== latest.current) return; // a newer question is running
      setResults(data.results ?? []);
      setAnswer(typeof data.answer === "string" ? data.answer : null);
    } catch (e) {
      if (id === latest.current) setError(e instanceof Error && e.message ? e.message : "Could not get an answer. Please try again.");
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (asked) run(asked);
  }, [asked, run]);

  return (
    <Page title="Ask" intro="Ask in your own words. Helm answers only from your meetings, and names the ones it used.">
      <form onSubmit={(e) => { e.preventDefault(); run(question); }} className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-soft" aria-hidden />
          <input value={question} onChange={(e) => setQuestion(e.target.value)} aria-label="Your question" placeholder="Why did we change the venue?" className="w-full rounded-full border border-line-2 py-3 pr-4 pl-12 text-ink placeholder:text-soft focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand" />
        </div>
        <button disabled={loading} className={`${btn.primary} px-6`}>{loading ? "Looking..." : "Ask"}</button>
      </form>

      {!shown && (
        <div className="mt-8">
          <p className="text-soft">Try one of these</p>
          <ul className="mt-2 flex flex-wrap gap-2">{TRY.map((t) => <li key={t}><button onClick={() => run(t)} className={btn.second}>{t}</button></li>)}</ul>
        </div>
      )}
      {error && <div className="mt-6"><Problem retry={() => run(shown)}>{error}</Problem></div>}

      <div aria-live="polite">
        {loading && <div className="mt-8 h-32 animate-pulse rounded-2xl bg-panel" aria-label="Looking through your meetings" />}
        {answer && (
          <section className="mt-8 rounded-2xl bg-night p-6 text-paper md:p-8">
            <h2 className="text-[#c6cfea]">{shown}</h2>
            <p className="mt-2 max-w-[62ch] text-xl leading-relaxed whitespace-pre-line">{answer.replace(/\s*\[([^\]]+)\]/g, " ($1)")}</p>
          </section>
        )}
        {results && !answer && !error && <p className="mt-8 text-soft">{results.length ? "No clear answer, but these came up." : "Nothing about that in your meetings yet. Try other words."}</p>}
      </div>
      {results && results.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold text-ink">Where this comes from</h2>
          <ul className="mt-1 divide-y divide-line">
            {results.map((r, i) => (
              <li key={i} className="py-4">
                <p className="font-medium text-ink">{r.text}</p>
                {r.source_quote && <Said className="mt-1.5 block text-sm">{r.source_quote}</Said>}
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-soft">
                  {r.owner && r.owner !== "unassigned" && <Who name={r.owner} />}
                  <span>{[r.type === "decision" ? "Decision" : r.type === "action_item" ? "Task" : "", r.meeting_title].filter(Boolean).join(", ")}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}
