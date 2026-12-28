/**
 * Rule-based proof checks: does the transcript really contain the quote, the
 * owner, the deadline and the amount this item claims? These need no AI, so
 * they cannot hallucinate, and they run even if every provider is down.
 * Stored in items.enkrypt_checks.evidence and shown in the proof view.
 */
import { findAmounts, formatAmount, unsupportedAmounts } from "./money.ts";

export type Check = {
  id: "quote" | "owner" | "deadline" | "amount";
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
};

export type EvidenceInput = {
  text: string;
  owner?: string | null;
  deadline_raw?: string | null;
  source_quote?: string | null;
  transcript: string;
};

const norm = (s: string) =>
  s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const words = (s: string) => norm(s).split(" ").filter(Boolean);
const containsWords = (hay: string, needle: string) => ` ${norm(hay)} `.includes(` ${norm(needle)} `);

/** The transcript line holding the quote, plus its neighbours. */
export function quoteWindow(transcript: string, quote: string, around = 3): string | null {
  const lines = transcript.split(/\r?\n/).filter((l) => l.trim());
  const q = norm(quote);
  if (!q) return null;
  let at = lines.findIndex((l) => ` ${norm(l)} `.includes(` ${q} `));
  if (at < 0) {
    // Quote may span lines or drop a filler word: take the best-overlapping line.
    const qw = new Set(words(quote));
    let best = 0;
    lines.forEach((l, i) => {
      const lw = new Set(words(l));
      const share = [...qw].filter((w) => lw.has(w)).length / qw.size;
      if (share > best) [best, at] = [share, i];
    });
    if (best < 0.5) return null;
  }
  return lines.slice(Math.max(0, at - around), at + around + 1).join("\n");
}

export function checkEvidence(i: EvidenceInput): Check[] {
  const checks: Check[] = [];
  const quote = i.source_quote?.trim() ?? "";
  const window = quoteWindow(i.transcript, quote);

  if (quote && containsWords(i.transcript, quote)) {
    checks.push({ id: "quote", label: "Quote", status: "pass", detail: "These exact words are in the transcript." });
  } else if (window) {
    checks.push({ id: "quote", label: "Quote", status: "warn", detail: "Close to what was said, but not word for word." });
  } else {
    checks.push({ id: "quote", label: "Quote", status: "fail", detail: "These words were not found in the transcript." });
  }

  if (i.owner?.trim()) {
    const first = words(i.owner)[0] ?? "";
    const near = window && first && containsWords(window, first);
    const anywhere = first && containsWords(i.transcript, first);
    checks.push({
      id: "owner",
      label: "Owner",
      status: near ? "pass" : anywhere ? "warn" : "fail",
      detail: near
        ? `${i.owner} speaks or is named next to the quote.`
        : anywhere
          ? `${i.owner} is in the meeting, but not near this quote.`
          : `${i.owner} is never mentioned in the meeting.`,
    });
  }

  if (i.deadline_raw?.trim()) {
    const near = window && containsWords(window, i.deadline_raw);
    const said = near || containsWords(i.transcript, i.deadline_raw);
    checks.push({
      id: "deadline",
      label: "Deadline",
      status: near ? "pass" : "warn",
      detail: near
        ? `"${i.deadline_raw}" was said next to the quote.`
        : said
          ? `"${i.deadline_raw}" was said elsewhere in the meeting.`
          : `"${i.deadline_raw}" was not said in these words.`,
    });
  }

  const amounts = findAmounts(i.text);
  if (amounts.length) {
    const neverSaid = unsupportedAmounts(i.text, i.transcript);
    const notNear = unsupportedAmounts(i.text, window ?? "");
    checks.push({
      id: "amount",
      label: "Amount",
      status: neverSaid.length ? "fail" : notNear.length ? "warn" : "pass",
      detail: neverSaid.length
        ? `${neverSaid.map(formatAmount).join(", ")} was never said in the meeting.`
        : notNear.length
          ? `${notNear.map(formatAmount).join(", ")} was said, but not next to this quote.`
          : `${amounts.map(formatAmount).join(", ")} matches what was said.`,
    });
  }
  return checks;
}

export type ReviewState = "auto" | "pending_review" | "quarantined";

/**
 * Final trust = the AI checkers' score, capped by the rule checks. Rules can
 * only lower trust: a failed rule needs a person; an amount nobody said is
 * quarantined.
 */
export function applyEvidence(score: number, checks: Check[]): { trust_score: number; review_state: ReviewState } {
  let trust = score;
  for (const c of checks) {
    if (c.id === "amount" && c.status === "fail") trust = Math.min(trust, 0.3);
    else if (c.status === "fail") trust = Math.min(trust, 0.6);
    else if (c.status === "warn" && c.id !== "deadline") trust = Math.min(trust, 0.75);
  }
  return {
    trust_score: trust,
    review_state: trust >= 0.85 ? "auto" : trust >= 0.6 ? "pending_review" : "quarantined",
  };
}
