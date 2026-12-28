import { Check as CheckIcon, AlertTriangle, X, Minus, type LucideIcon } from "lucide-react";
import type { ItemChecks } from "../types";

type Status = "pass" | "warn" | "fail" | "none";
type Row = { key: string; label: string; status: Status; detail: string; by: string };

const LOOK: Record<Status, { icon: LucideIcon; color: string; word: string }> = {
  pass: { icon: CheckIcon, color: "var(--success)", word: "Passed" },
  warn: { icon: AlertTriangle, color: "var(--warning)", word: "Unsure" },
  fail: { icon: X, color: "var(--danger)", word: "Failed" },
  none: { icon: Minus, color: "var(--text-tertiary)", word: "Not run" },
};

const SECOND_OPINION: Record<string, string> = {
  supported: "A second AI read the whole meeting and agrees.",
  wrong_owner: "The second AI says this belongs to someone else.",
  wrong_deadline: "The second AI heard a different deadline.",
  wrong_amount: "The second AI heard a different amount.",
  not_agreed: "The second AI says the team discussed this but never agreed to it.",
  invented: "The second AI found nothing in the meeting to support this.",
};

function rowsFrom(checks: ItemChecks): Row[] {
  const rows: Row[] = (checks.evidence ?? []).map((c) => ({
    key: c.id,
    label: c.label,
    status: c.status,
    detail: c.detail,
    by: "Helm rule",
  }));
  if (checks.verifier) {
    const { verdict, why } = checks.verifier;
    rows.unshift({
      key: "verifier", label: "Second opinion", by: "Helm Verifier",
      status: verdict === "supported" ? "pass" : verdict.startsWith("wrong_") ? "warn" : "fail",
      detail: `${SECOND_OPINION[verdict] ?? ""}${why ? ` ${why}` : ""}`,
    });
  }
  if (checks.unavailable) {
    rows.push({
      key: "ai", label: "Meaning", status: "none", by: "Helm Verifier",
      detail: "The second AI could not check this one, so a person decides.",
    });
  } else if (typeof checks.adherence_score === "number") {
    const ok = checks.adherence_score === 1;
    rows.push({
      key: "adherence", label: "Meaning", status: ok ? "pass" : "fail", by: "Earlier AI check",
      detail: ok ? "The item says what the speaker meant." : "The item says something the transcript does not support.",
    });
    if (typeof checks.relevancy_score === "number") {
      const on = checks.relevancy_score === 1;
      rows.push({
        key: "relevancy", label: "Relevance", status: on ? "pass" : "warn", by: "Earlier AI check",
        detail: on ? "It is a real outcome of this meeting." : "It may be side talk rather than an outcome.",
      });
    }
  }
  return rows;
}

/** Marks the words in the quote that prove the amount or deadline. */
function Quote({ text, marks }: { text: string; marks: string[] }) {
  const hit = marks
    .filter(Boolean)
    .map((m) => ({ m, at: text.toLowerCase().indexOf(m.toLowerCase()) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)[0];
  if (!hit) return <>{text}</>;
  const end = hit.at + hit.m.length;
  return (
    <>
      {text.slice(0, hit.at)}
      <mark className="rounded bg-blue-900 px-1 text-blue-300">{text.slice(hit.at, end)}</mark>
      {text.slice(end)}
    </>
  );
}

/** "Why should I trust this?" — the quote, then every checker's verdict. */
export default function ProofPanel({
  quote,
  speakerMoment,
  meetingTitle,
  deadline,
  checks,
  children,
}: {
  quote: string | null;
  speakerMoment?: string | null;
  meetingTitle?: string | null;
  deadline?: string | null;
  checks: ItemChecks | null | undefined;
  children?: React.ReactNode;
}) {
  const rows = checks ? rowsFrom(checks) : [];
  const passed = rows.filter((r) => r.status === "pass").length;
  return (
    <section aria-label="Proof" className="mb-6 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <h2 className="font-display text-sm font-semibold text-white">Why trust this?</h2>
        {rows.length > 0 && (
          <span className="font-mono text-xs text-slate-400">
            {passed} of {rows.length} checks passed
          </span>
        )}
      </header>
      {quote && (
        <div className="px-4 py-4">
          <blockquote className="text-base leading-relaxed text-slate-100">
            “<Quote text={quote} marks={[deadline ?? ""]} />”
          </blockquote>
          <p className="mt-2 text-xs text-slate-400">
            Said in {meetingTitle || "the meeting"}
            {speakerMoment ? ` at ${speakerMoment}` : ""}
          </p>
          {children}
        </div>
      )}
      {rows.length > 0 ? (
        <ul className="divide-y divide-slate-800 border-t border-slate-800">
          {rows.map((r) => {
            const { icon: Icon, color, word } = LOOK[r.status];
            return (
              <li key={r.key} className="flex items-start gap-3 px-4 py-2.5">
                <Icon size={16} style={{ color }} className="mt-0.5 shrink-0" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-200">
                    <span className="font-medium">{r.label}</span>
                    <span className="sr-only"> {word}.</span>
                    <span className="text-slate-400"> · {r.detail}</span>
                  </p>
                </div>
                <span className="shrink-0 text-xs text-slate-400">{r.by}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="border-t border-slate-800 px-4 py-3 text-sm text-slate-400">
          This item was saved before Helm kept individual checks, so only its trust score is available.
        </p>
      )}
    </section>
  );
}
