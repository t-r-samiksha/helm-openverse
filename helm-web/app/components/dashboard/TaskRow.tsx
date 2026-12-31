import Link from "next/link";
import { Check } from "lucide-react";
import type { Item } from "../types";
import { Due, isLate, Said, Who } from "../ui";

/** One task in a list. The round button marks it done. */
export default function TaskRow({ item, onDone, waitingFor, quote, showOwner = true }: {
  item: Item; onDone?: (id: string) => void; waitingFor?: string; quote?: boolean; showOwner?: boolean;
}) {
  const done = item.status === "done";
  return (
    <li className="flex items-start gap-3 py-3.5">
      {onDone && (
        <button onClick={() => onDone(item.id)} disabled={done} aria-label={done ? "Done" : `Mark as done: ${item.text}`}
          className={`group mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${done ? "border-ok bg-ok text-paper" : "border-line-2 text-transparent hover:border-ok hover:text-ok"}`}>
          <Check size={14} strokeWidth={3} aria-hidden />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <Link href={`/items/${item.id}`} className={`font-medium hover:underline ${done ? "text-soft line-through" : "text-ink"}`}>{item.text}</Link>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-soft">
          {showOwner && <Who name={item.owner} />}
          <Due item={item} />
          {waitingFor && <span>Waiting for: {waitingFor}</span>}
          {item.status === "at_risk" && !isLate(item) && <span className="font-medium text-warn">At risk</span>}
        </p>
        {quote && item.source_quote && <Said className="mt-1.5 block text-sm">{item.source_quote}</Said>}
      </div>
    </li>
  );
}
