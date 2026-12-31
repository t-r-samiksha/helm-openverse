"use client";
import { apiFetch } from "@/app/lib/apiFetch";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { CalendarPlus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { PROJECT_ID } from "../lib/project";
import type { CalendarEvent } from "../components/calendar/CalendarGrid";
import ReminderBell from "../components/calendar/ReminderBell";
import ReminderCreateModal from "../components/calendar/ReminderCreateModal";
import { btn, Dialog, Empty, field, Page, Problem } from "../components/ui";

const CalendarGrid = dynamic(() => import("../components/calendar/CalendarGrid"), {
  ssr: false,
  loading: () => <div className="h-[72vh] animate-pulse rounded-2xl bg-panel" />,
});

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reminderItems, setReminderItems] = useState<{ id: string; text: string }[]>([]);
  const [showReminder, setShowReminder] = useState(false);
  const [reminderRefresh, setReminderRefresh] = useState(0);

  // Schedule-meeting modal.
  const [showSchedule, setShowSchedule] = useState(false);
  const [schedTitle, setSchedTitle] = useState("");
  const [schedTime, setSchedTime] = useState("");
  const [scheduling, setScheduling] = useState(false);
  const [schedError, setSchedError] = useState<string | null>(null);

  async function scheduleMeeting() {
    if (!schedTitle.trim()) return setSchedError("Give the meeting a name.");
    if (!schedTime) return setSchedError("Pick a day and time.");
    setScheduling(true);
    setSchedError(null);
    try {
      const res = await apiFetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: PROJECT_ID,
          scheduled_time: new Date(schedTime).toISOString(),
          status: "scheduled",
          title: schedTitle.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not schedule the meeting.");
      setShowSchedule(false);
      setSchedTitle("");
      setSchedTime("");
      await load();
    } catch (e) {
      setSchedError(e instanceof Error ? e.message : "Could not schedule the meeting.");
    } finally {
      setScheduling(false);
    }
  }

  async function load() {
    const itemsRes = await supabase
      .from("items")
      .select("id, text, owner, deadline_iso, status")
      .eq("type", "action_item")
      .eq("review_state", "auto")
      .not("deadline_iso", "is", null);

    if (itemsRes.error) {
      setError(itemsRes.error.message);
      setEvents([]);
      return;
    }

    const deadlineEvents: CalendarEvent[] = (itemsRes.data ?? []).map((it: {
      id: string; text: string; owner: string | null; deadline_iso: string; status: string;
    }) => {
      // A deadline is a day, not a moment: midnight UTC would show as 5:30 AM in India.
      const d = new Date(`${it.deadline_iso.slice(0, 10)}T00:00`);
      return {
        id: it.id,
        title: it.text,
        owner: it.owner,
        start: d,
        end: d,
        allDay: true,
        kind: "deadline" as const,
        status: it.status,
        href: `/items/${it.id}`,
      };
    });

    let roomEvents: CalendarEvent[] = [];
    try {
      const roomsRes = await supabase.from("rooms").select("*");
      if (!roomsRes.error && roomsRes.data) {
        roomEvents = roomsRes.data
          .filter((r: { scheduled_time: string | null }) => r.scheduled_time)
          .map((r: { id: string; jitsi_room_name: string | null; title?: string | null; scheduled_time: string; meeting_id: string | null }) => {
            const d = new Date(r.scheduled_time);
            return {
              id: r.id,
              title: r.title || r.jitsi_room_name || "Meeting",
              start: d,
              end: new Date(d.getTime() + 60 * 60 * 1000),
              kind: "room" as const,
              // A planned meeting opens its room; a finished one opens its notes.
              href: r.meeting_id ? `/meetings/${r.meeting_id}` : `/rooms/${r.jitsi_room_name}`,
            };
          });
      }
    } catch {
      /* No rooms: deadlines only. */
    }

    setReminderItems((itemsRes.data ?? []).map((it: { id: string; text: string }) => ({ id: it.id, text: it.text })));
    setError(null);
    setEvents([...deadlineEvents, ...roomEvents]);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  return (
    <Page wide title="Calendar" intro="Every deadline and planned meeting. Open one to see more."
      actions={
        <>
          <ReminderBell refreshKey={reminderRefresh} onNew={() => setShowReminder(true)} />
          <button onClick={() => { setSchedError(null); setShowSchedule(true); }} className={btn.primary}><CalendarPlus size={17} aria-hidden />Schedule a meeting</button>
        </>
      }>
      {showSchedule && (
        <Dialog title="Schedule a meeting" onClose={() => !scheduling && setShowSchedule(false)}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); scheduleMeeting(); }}>
            <label className="block text-sm font-medium text-ink">Name<input value={schedTitle} onChange={(e) => setSchedTitle(e.target.value)} placeholder="Sponsor call" className={`${field} mt-1.5`} /></label>
            <label className="block text-sm font-medium text-ink">Day and time<input type="datetime-local" value={schedTime} onChange={(e) => setSchedTime(e.target.value)} className={`${field} mt-1.5`} /></label>
            {schedError && <Problem>{schedError}</Problem>}
            <button disabled={scheduling} className={`${btn.primary} w-full`}>{scheduling ? "One moment..." : "Schedule it"}</button>
          </form>
        </Dialog>
      )}
      {showReminder && <ReminderCreateModal items={reminderItems} onClose={() => setShowReminder(false)} onCreated={() => setReminderRefresh((k) => k + 1)} />}
      {error ? <Problem retry={load}>Could not load the calendar.</Problem>
        : events === null ? <div className="h-[72vh] animate-pulse rounded-2xl bg-panel" />
        : events.length === 0 ? <Empty title="Nothing planned">Deadlines from your meetings show up here on their own.</Empty>
        : <CalendarGrid events={events} />}
    </Page>
  );
}
