import Link from "next/link";
import { ArrowRight, GitCompareArrows } from "lucide-react";

export type ConflictSide = {
  id: string;
  text?: string | null;
  quote?: string | null;
  meetingTitle?: string | null;
  meetingDate?: string | null;
};

const day = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;

function Side({ side, when }: { side: ConflictSide; when: "Before" | "Now" }) {
  const now = when === "Now";
  return (
    <Link
      href={`/items/${side.id}`}
      className={`block min-w-0 rounded-lg border px-4 py-3 transition-colors hover:border-blue-500 ${
        now ? "border-amber-800 bg-slate-900" : "border-slate-800 bg-slate-950"
      }`}
    >
      <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-slate-400">
        <span className={`font-medium ${now ? "text-amber-300" : "text-slate-300"}`}>{when}</span>
        <span>{[day(side.meetingDate), side.meetingTitle].filter(Boolean).join(" · ")}</span>
      </p>
      <p className={`mt-1.5 text-sm ${now ? "text-white" : "text-slate-300"}`}>{side.text ?? "Open this decision"}</p>
      {side.quote && <p className="mt-2 text-xs italic leading-relaxed text-slate-400">“{side.quote}”</p>}
    </Link>
  );
}

/** Two decisions that cannot both stand, with the words behind each. */
export default function ContradictionAlert({
  description,
  before,
  now,
}: {
  description: string;
  before: ConflictSide;
  now: ConflictSide;
}) {
  return (
    <article className="rounded-xl border border-amber-800 bg-amber-950 p-4">
      <p className="flex items-start gap-2 text-sm font-medium text-amber-200">
        <GitCompareArrows size={16} className="mt-0.5 shrink-0" aria-hidden />
        {description}
      </p>
      <div className="mt-3 grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
        <Side side={before} when="Before" />
        <ArrowRight size={16} className="mx-auto rotate-90 text-amber-400 sm:rotate-0" aria-hidden />
        <Side side={now} when="Now" />
      </div>
    </article>
  );
}
