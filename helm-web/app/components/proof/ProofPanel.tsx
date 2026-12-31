import { Check as CheckIcon, AlertTriangle, X, Minus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ItemChecks } from "../types";
import { Said } from "../ui";

type Status = "pass" | "warn" | "fail" | "none";
type Row = { key: string; label: string; status: Status; detail: string; by: string };

const LOOK: Record<Status, { icon: LucideIcon; tint: string; word: string }> = {
  pass: { icon: CheckIcon, tint: "bg-ok-tint text-ok", word: "Passed" },
  warn: { icon: AlertTriangle, tint: "bg-warn-tint text-warn", word: "Unsure" },
  fail: { icon: X, tint: "bg-bad-tint text-bad", word: "Failed" },
  none: { icon: Minus, tint: "bg-fill text-soft", word: "Not run" },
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

/** "Why should I trust this?": the exact words, then every check's answer. */
export default function ProofPanel({ quote, speakerMoment, meeting, checks }: {
  quote: string | null; speakerMoment?: string | null; meeting?: { id: string; title: string } | null; checks: ItemChecks | null | undefined;
}) {
  const rows = checks ? rowsFrom(checks) : [];
  const passed = rows.filter((r) => r.status === "pass").length;
  return (
    <section aria-label="Proof">
      {quote && (
        <div className="rounded-2xl bg-panel p-5 md:p-6">
          <h2 className="font-semibold text-ink">The exact words</h2>
          <Said className="mt-3 block text-xl font-medium md:text-[1.4rem]">{quote}</Said>
          {meeting && (
            <p className="mt-4 text-sm text-soft">
              Said in <Link href={`/meetings/${meeting.id}`} className="font-medium text-brand hover:underline">{meeting.title}</Link>{speakerMoment ? ` at ${speakerMoment}` : ""}
            </p>
          )}
        </div>
      )}
      <div className="mt-8">
        <h2 className="flex flex-wrap items-baseline justify-between gap-2 text-lg font-semibold text-ink">
          Why trust this?{rows.length > 0 && <span className="text-sm font-normal text-soft">{passed === rows.length ? "All" : `${passed} of`} {rows.length} checks passed</span>}
        </h2>
        {rows.length > 0 ? (
          <ul className="mt-2 divide-y divide-line">
            {rows.map((r) => {
              const { icon: Icon, tint, word } = LOOK[r.status];
              return (
                <li key={r.key} className="flex items-start gap-3.5 py-3">
                  <span className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${tint}`}><Icon size={14} strokeWidth={3} aria-hidden /></span>
                  <p className="min-w-0 flex-1"><b className="font-semibold text-ink">{r.label}</b><span className="sr-only"> {word}.</span><span className="block text-sm text-soft">{r.detail}</span></p>
                </li>
              );
            })}
          </ul>
        ) : <p className="mt-2 text-soft">This was saved before Helm kept each check, so only the score is available.</p>}
      </div>
    </section>
  );
}
