const LOOK: Record<string, [string, string]> = {
  open: ["To do", "bg-fill text-ink-2"],
  in_progress: ["In progress", "bg-brand-tint text-brand"],
  at_risk: ["At risk", "bg-warn-tint text-warn"],
  blocked: ["Blocked", "bg-bad-tint text-bad"],
  done: ["Done", "bg-ok-tint text-ok"],
};

/** A task's status, in the same words as the board. */
export default function StatusPill({ status, className = "" }: { status: string; className?: string }) {
  const [label, look] = LOOK[status] ?? LOOK.open;
  return <span className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-sm font-medium ${look} ${className}`}>{label}</span>;
}
