"use client";
import { apiFetch } from "@/app/lib/apiFetch";

import { useManagerGuard } from "../lib/useRole";

import { useEffect, useState } from "react";
import { btn, Page } from "../components/ui";

/** Downloads a report that needs you to be signed in. */
async function save(path: string, name: string) {
  const res = await apiFetch(path).catch(() => null);
  if (!res?.ok) return alert("Could not download the report. Please try again.");
  const url = URL.createObjectURL(new Blob([JSON.stringify(await res.json(), null, 2)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Trace = {
  id: string;
  timestamp: string;
  model: string;
  prompt_hash: string;
  latency_ms: number;
  input_tokens: number;
  output_tokens: number;
  status: "success" | "error" | "rate_limited";
  endpoint: string;
};
type Stats = {
  total_calls: number;
  avg_latency_ms: number;
  error_rate: number;
  rate_limit_hits: number;
  models_used: string[];
  total_input_tokens: number;
  total_output_tokens: number;
};
type Health = {
  uptime_seconds: number;
  memory: { rss_mb: number; heap_used_mb: number; heap_total_mb: number };
  node_version: string;
  last_llm_activity: string | null;
};
type Service = { ok: boolean; detail: string };
const SERVICES: [string, string, string][] = [
  ["supabase", "Database and sign-in", "Supabase"],
  ["vector_store", "Search memory", "Supabase pgvector"],
  ["groq", "Speech to text and answers", "Groq, running Whisper and gpt-oss-120b"],
  ["verifier", "Second opinion on every task", "Adaption Labs, with Groq as backup"],
  ["gemini", "Finding related tasks by meaning", "Gemini embeddings"],
  ["email", "Reminder emails", "Resend"],
];
const SAFETY = [
  ["Private details", "Phone numbers, emails and card numbers are hidden before storage and before any AI reads the text."],
  ["Commands hidden in a meeting", "Text that tries to give the AI orders is spotted and ignored."],
  ["Unproven tasks", "Over 0.85 trust goes to the board, 0.60 to 0.85 asks the lead, and anything lower is held back."],
  ["Connections", "Everything travels over HTTPS, and the database is encrypted where it is stored."],
  ["Abuse", "Each visitor can make 60 requests a minute to the meeting and search features."],
];

export default function ObservabilityPage() {
  useManagerGuard();
  const [traces, setTraces] = useState<Trace[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [services, setServices] = useState<Record<string, Service> | null>(null);

  async function load() {
    try {
      const [t, h] = await Promise.all([
        apiFetch("/api/observability/traces?limit=50").then((r) => r.json()),
        apiFetch("/api/observability/health").then((r) => r.json()),
      ]);
      setTraces((t.traces ?? []).slice().reverse());
      setStats(t.stats ?? null);
      setHealth(h ?? null);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    apiFetch("/api/settings/health").then((r) => r.json()).then((d) => setServices(d.services ?? null)).catch(() => {});
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, []);

  const statusColor = (s: string) =>
    s === "success" ? "text-ok" : s === "rate_limited" ? "text-warn" : "text-bad";

  return (
    <Page wide title="Under the hood" back={{ href: "/settings", label: "Settings" }} intro="What is running, every AI call it makes, and how your data is kept."
      actions={<><button onClick={() => save("/api/architecture", "helm-architecture.json")} className={btn.second}>Architecture (JSON)</button><button onClick={() => save("/api/compliance/status", "helm-safety-report.json")} className={btn.second}>Safety report (JSON)</button></>}>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
        <section>
          <h2 className="text-lg font-semibold text-ink">What is running</h2>
          <ul className="mt-2 divide-y divide-line">
            {SERVICES.map(([key, name, by]) => {
              const s = services?.[key];
              return (
                <li key={key} className="flex items-start gap-3 py-3">
                  <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${!s ? "bg-line-2" : s.ok ? "bg-ok" : "bg-bad"}`} aria-hidden />
                  <p className="min-w-0"><span className="font-medium text-ink">{name}</span><span className="block text-sm break-words text-soft">{by}{s && !s.ok && <span className="block text-bad">{s.detail}</span>}</span></p>
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-ink">How your data is kept</h2>
          <dl className="mt-2 divide-y divide-line">{SAFETY.map(([a, b]) => <div key={a} className="py-3"><dt className="font-medium text-ink">{a}</dt><dd className="text-sm text-soft">{b}</dd></div>)}</dl>
        </section>
      </div>

      <section className="mt-12">
        <h2 className="text-lg font-semibold text-ink">Recent AI calls</h2>
        <p className="text-soft">
          {stats?.total_calls ? `${stats.total_calls} calls, ${(stats.avg_latency_ms / 1000).toFixed(1)} seconds each on average, ${Math.round(stats.error_rate * 100)}% failed, ${(stats.total_input_tokens + stats.total_output_tokens).toLocaleString("en-IN")} tokens in total.` : "None since the server started. Ask Helm a question and it shows up here."}
          {health && ` This server has been awake for ${Math.max(1, Math.floor(health.uptime_seconds / 60))} minutes.`}
        </p>
        {traces.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead><tr className="border-b border-line-2 text-soft">{["When", "What for", "Model", "Took", "Tokens in and out", "Result"].map((h) => <th key={h} scope="col" className="py-2 pr-6 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {traces.map((t) => (
                  <tr key={t.id} className="border-b border-line text-ink-2">
                    <td className="py-2.5 pr-6 text-soft">{new Date(t.timestamp).toLocaleTimeString("en-IN")}</td>
                    <td className="py-2.5 pr-6 text-ink">{t.endpoint}</td>
                    <td className="py-2.5 pr-6">{t.model}</td>
                    <td className="py-2.5 pr-6 tabular-nums">{(t.latency_ms / 1000).toFixed(1)} s</td>
                    <td className="py-2.5 pr-6 tabular-nums">{t.input_tokens} and {t.output_tokens}</td>
                    <td className={`py-2.5 font-medium ${statusColor(t.status)}`}>{t.status === "success" ? "Worked" : t.status === "rate_limited" ? "Had to wait" : "Failed"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Page>
  );
}
