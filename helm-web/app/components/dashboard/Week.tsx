import Link from "next/link";
import type { Item } from "../types";
import { Avatar, daysTo, isLate, isoToday } from "../ui";

function Chip({ item, late }: { item: Item; late?: boolean }) {
  return (
    <Link href={`/items/${item.id}`} className={`block rounded-lg p-2.5 text-[0.84375rem] leading-snug text-ink hover:ring-2 hover:ring-brand ${late ? "bg-page" : "bg-panel"}`}>
      <span className="line-clamp-3">{item.text}</span>
      <span className="mt-2 flex items-center gap-1.5 text-soft"><Avatar name={item.owner} size={20} />{late ? <span className="font-medium text-bad">{-daysTo(item.deadline_iso!)}d late</span> : <span className="truncate">{item.owner ?? "No owner"}</span>}</span>
    </Link>
  );
}

/** What is due, day by day, with anything late in front. */
export default function Week({ tasks }: { tasks: Item[] }) {
  const live = tasks.filter((t) => t.status !== "done" && t.deadline_iso);
  const late = live.filter(isLate).sort((a, b) => a.deadline_iso!.localeCompare(b.deadline_iso!));
  const days = Array.from({ length: 7 }, (_, i) => isoToday(i));
  const later = live.filter((t) => daysTo(t.deadline_iso!) > 6).length;
  return (
    <>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
        {late.length > 0 && (
          <div className="w-52 shrink-0 rounded-xl bg-bad-tint p-2">
            <p className="px-1 pt-1 pb-2 text-sm font-semibold text-bad">Late</p>
            <div className="space-y-2">{late.map((t) => <Chip key={t.id} item={t} late />)}</div>
          </div>
        )}
        {days.map((d, i) => {
          const due = live.filter((t) => t.deadline_iso!.slice(0, 10) === d);
          const date = new Date(`${d}T12:00:00`);
          return (
            <div key={d} className={`min-h-44 shrink-0 rounded-xl border p-2 ${due.length ? "w-44 grow" : "w-24 grow-[0.35]"} ${i === 0 ? "border-brand" : "border-line"}`}>
              <p className={`px-1 pt-1 pb-2 text-sm ${i === 0 ? "font-semibold text-brand" : "text-soft"}`}>{i === 0 ? "Today" : `${date.toLocaleDateString("en-IN", { weekday: "short" })} ${date.getDate()}`}</p>
              <div className="space-y-2">{due.map((t) => <Chip key={t.id} item={t} />)}</div>
            </div>
          );
        })}
      </div>
      {later > 0 && <p className="mt-2 text-sm text-soft">{later} more due after that. <Link href="/calendar" className="font-medium text-brand hover:underline">See the calendar</Link></p>}
    </>
  );
}
