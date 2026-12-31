"use client";
import { apiFetch } from "@/app/lib/apiFetch";

import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { PROJECT_ID } from "../../lib/project";
import { btn } from "../ui";

type Reminder = { id: string; message: string; remind_at: string; sent?: boolean };

/** Your own reminders that are still to come, and a way to add one. */
export default function ReminderBell({ refreshKey = 0, onNew }: { refreshKey?: number; onNew: () => void }) {
  const [open, setOpen] = useState(false);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await apiFetch(`/api/reminders?project_id=${PROJECT_ID}`);
        const data = await res.json();
        if (!active) return;
        const now = Date.now();
        const upcoming = ((data.reminders as Reminder[]) ?? []).filter(
          (r) => !r.sent && new Date(r.remind_at).getTime() >= now
        );
        setReminders(upcoming);
      } catch {
        /* ignore */
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className={btn.second}>
        <Bell size={17} aria-hidden />Reminders{reminders.length > 0 && ` (${reminders.length})`}
      </button>
      {open && (
        <div className="absolute left-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-line bg-page shadow-xl md:right-0 md:left-auto">
          {reminders.length === 0 ? <p className="px-5 py-5 text-sm text-soft">No reminders set.</p> : (
            <ul className="max-h-72 divide-y divide-line overflow-y-auto">
              {reminders.map((r) => (
                <li key={r.id} className="px-5 py-3">
                  <p className="text-sm font-medium text-ink">{r.message}</p>
                  <p className="text-sm text-soft">{new Date(r.remind_at).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
                </li>
              ))}
            </ul>
          )}
          <button onClick={() => { setOpen(false); onNew(); }} className="w-full border-t border-line px-5 py-3 text-left text-sm font-semibold text-brand hover:bg-fill">Remind me about a task</button>
        </div>
      )}
    </div>
  );
}
