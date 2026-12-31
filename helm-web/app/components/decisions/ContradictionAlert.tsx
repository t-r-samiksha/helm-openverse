import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { niceDate, Said } from "../ui";

export type ConflictSide = { id: string; text?: string | null; quote?: string | null; meetingTitle?: string | null; meetingDate?: string | null };

function Side({ side, now }: { side: ConflictSide; now?: boolean }) {
  return (
    <Link href={`/items/${side.id}`} className={`block min-w-0 rounded-xl p-4 hover:ring-2 hover:ring-brand ${now ? "bg-page" : "bg-page/60"}`}>
      <p className="text-sm text-soft"><b className={`font-semibold ${now ? "text-ink" : ""}`}>{now ? "Now" : "Before"}</b>{side.meetingDate && `, ${niceDate(side.meetingDate)}`}{side.meetingTitle && `, ${side.meetingTitle}`}</p>
      <p className={`mt-1 ${now ? "font-medium text-ink" : "text-soft line-through"}`}>{side.text ?? "Open this decision"}</p>
      {side.quote && <Said className="mt-2 block text-sm">{side.quote}</Said>}
    </Link>
  );
}

/** Two decisions that cannot both stand, with the words behind each. */
export default function ContradictionAlert({ description, before, now }: { description: string; before: ConflictSide; now: ConflictSide }) {
  return (
    <article className="rounded-2xl bg-warn-tint p-3">
      <h3 className="px-2 pt-1 pb-3 text-[1.0625rem] font-semibold text-ink">{description}</h3>
      <div className="grid items-center gap-2 md:grid-cols-[1fr_auto_1.15fr]">
        <Side side={before} />
        <ArrowRight size={20} className="mx-auto rotate-90 text-warn md:rotate-0" aria-hidden />
        <Side side={now} now />
      </div>
    </article>
  );
}
