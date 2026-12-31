// Shared shape for a row from the Supabase `items` table.
// Mirrors the columns used across the dashboard, review, and meeting pages.

export type ItemStatus = "open" | "in_progress" | "at_risk" | "blocked" | "done";
export type ItemType = "decision" | "action_item";

/** items.enkrypt_checks: the second opinion plus Helm's own rule checks (lib/evidence.ts). */
export type ItemChecks = {
  // Older items only.
  adherence_score?: number;
  relevancy_score?: number;
  unavailable?: boolean;
  /** Helm Verifier's second opinion (lib/verifier.ts). */
  verifier?: { verdict: string; why: string | null; fix: string | null; owner?: string | null; deadline?: string | null } | null;
  evidence?: { id: string; label: string; status: "pass" | "warn" | "fail"; detail: string }[];
};

export type Item = {
  id: string;
  meeting_id: string;
  project_id: string | null;
  type: ItemType;
  text: string;
  owner: string | null;
  deadline_raw: string | null;
  deadline_iso: string | null;
  status: ItemStatus;
  trust_score: number;
  review_state: string;
  source_quote: string | null;
  source_timestamp: number | null;
  dependency_hints: string[] | null;
  depends_on: string[] | null;
  supersedes_hint: string | null;
  supersedes_id: string | null;
  enkrypt_checks?: ItemChecks | null;
  external_links?: Record<string, { key: string; url: string }> | null;
  review_reason?: string | null;
  created_at: string;
};

export type Meeting = {
  id: string;
  title: string;
  date: string;
  source_type: string | null;
  created_at: string;
};

export const KANBAN_COLUMNS: { status: ItemStatus; label: string }[] = [
  { status: "open", label: "To do" },
  { status: "in_progress", label: "In progress" },
  { status: "at_risk", label: "At risk" },
  { status: "blocked", label: "Blocked" },
  { status: "done", label: "Done" },
];
