import { Lightbulb } from "lucide-react";
import { niceDate } from "../ui";

export type WeeklyReport = {
  id: string;
  week_start: string;
  week_end: string;
  meetings_count: number;
  tasks_completed: number;
  tasks_pending: number;
  major_decisions: string[];
  meeting_roi_scores: { title: string; itemCount: number }[];
  signals?: string[];
};

export default function WeeklyReportCard({ report: r }: { report: WeeklyReport }) {
  const total = r.tasks_completed + r.tasks_pending;
  const most = Math.max(1, ...r.meeting_roi_scores.map((m) => m.itemCount));
  return (
    <article className="rounded-2xl border border-line p-6 md:p-8">
      <p className="text-sm text-soft">{niceDate(r.week_start)} to {niceDate(r.week_end)}</p>
      <h2 className="mt-1 max-w-[30ch] text-2xl leading-snug font-semibold text-ink">
        {r.meetings_count} {r.meetings_count === 1 ? "meeting" : "meetings"}, {total ? `${r.tasks_completed} ${r.tasks_completed === 1 ? "task" : "tasks"} finished, ${r.tasks_pending} still to do` : "no tasks"}
      </h2>
      {total > 0 && <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-fill"><div className="h-full rounded-full bg-ok" style={{ width: `${(r.tasks_completed / total) * 100}%` }} /></div>}

      {!!r.signals?.length && (
        <ul className="mt-6 space-y-2 rounded-xl bg-brand-tint px-5 py-4">
          {r.signals.map((s, i) => <li key={i} className="flex gap-3 text-ink"><Lightbulb size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden />{s}</li>)}
        </ul>
      )}

      <div className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-[1.4fr_1fr]">
        {r.major_decisions.length > 0 && (
          <section>
            <h3 className="font-semibold text-ink">What was decided</h3>
            <ul className="mt-2 divide-y divide-line">{r.major_decisions.map((d, i) => <li key={i} className="py-2.5 text-ink-2">{d}</li>)}</ul>
          </section>
        )}
        {r.meeting_roi_scores.length > 0 && (
          <section>
            <h3 className="font-semibold text-ink">What each meeting produced</h3>
            <ul className="mt-3 space-y-3">
              {r.meeting_roi_scores.map((m, i) => (
                <li key={i} className="text-sm">
                  <span className="flex justify-between gap-4 text-ink"><span className="truncate">{m.title}</span><span className="shrink-0 text-soft">{m.itemCount} {m.itemCount === 1 ? "item" : "items"}</span></span>
                  <span className="mt-1.5 block h-2 rounded-full bg-[#8fa6ff]" style={{ width: `${Math.max(2, (m.itemCount / most) * 100)}%` }} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}
