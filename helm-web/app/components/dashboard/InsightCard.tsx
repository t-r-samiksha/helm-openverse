import Link from "next/link";

export type Insight = { id: string; text: string; actionLabel?: string; actionHref?: string };

/** Something Helm noticed across meetings. */
export default function InsightCard({ insight }: { insight: Insight }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-panel px-4 py-3.5">
      <p className="min-w-0 flex-1 text-ink">{insight.text}</p>
      {insight.actionLabel && insight.actionHref && <Link href={insight.actionHref} className="shrink-0 text-sm font-semibold text-brand hover:underline">{insight.actionLabel}</Link>}
    </div>
  );
}
