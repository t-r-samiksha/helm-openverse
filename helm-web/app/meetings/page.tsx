"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, Video } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";
import { supabase } from "@/lib/supabase";
import type { Item, Meeting } from "../components/types";
import { Avatar, btn, Dialog, Empty, field, Loading, Page, Problem, Toast } from "../components/ui";
import { PROJECT_ID } from "../lib/project";
import { useRole } from "../lib/useRole";

type Found = Pick<Item, "meeting_id" | "type" | "owner" | "status" | "review_state">;
const SHOW = 12;

export default function MeetingsPage() {
  const router = useRouter();
  const { isManager } = useRole();
  const [meetings, setMeetings] = useState<Meeting[] | null>(null);
  const [found, setFound] = useState<Found[]>([]);
  const [error, setError] = useState(false);
  const [limit, setLimit] = useState(SHOW);
  const [mode, setMode] = useState<"now" | "later" | null>(null);
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [toast, setToast] = useState("");

  async function load() {
    const [m, i] = await Promise.all([
      supabase.from("meetings").select("*").order("date", { ascending: false }),
      supabase.from("items").select("meeting_id, type, owner, status, review_state"),
    ]);
    setError(!!m.error);
    setMeetings((m.data as Meeting[]) ?? []);
    setFound((i.data as Found[]) ?? []);
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  function start(m: "now" | "later") {
    setMode(m);
    setTitle("");
    setTime("");
    setProblem("");
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const now = mode === "now";
      const res = await apiFetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_id: PROJECT_ID, scheduled_time: now ? null : new Date(time).toISOString(), status: now ? "live" : "scheduled", created_by: user?.id ?? null, title: title.trim() }),
      });
      const room = await res.json();
      if (!res.ok || !room.jitsi_room_name) throw new Error(room.error);
      // Remembers who hosts, so recording starts by itself in the room.
      try { localStorage.setItem(`helm_host_${room.jitsi_room_name}`, "1"); } catch { /* storage blocked */ }
      if (now) return router.push(`/rooms/${room.jitsi_room_name}`);
      setMode(null);
      setToast("Meeting scheduled. It is on the calendar.");
      setTimeout(() => setToast(""), 4000);
    } catch (err) {
      setProblem(err instanceof Error && err.message ? err.message : "Could not create the meeting. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Meetings" intro="Every conversation Helm has read, and what came out of it."
      actions={<>
        <button onClick={() => start("later")} className={btn.second}><CalendarPlus size={17} aria-hidden />Schedule</button>
        <button onClick={() => start("now")} className={btn.primary}><Video size={18} aria-hidden />Meet now</button>
      </>}>
      <Link href="/meetings/next" className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-tint px-5 py-4 hover:ring-2 hover:ring-brand">
        <span><b className="block font-semibold text-ink">Meeting your team soon?</b><span className="text-sm text-ink-2">See what was promised last time, what is late and what changed.</span></span>
        <span className="font-semibold text-brand">Get the opener</span>
      </Link>

      {error ? <Problem retry={load}>Could not load the meetings.</Problem> : meetings === null ? <Loading /> : meetings.length === 0 ? (
        <Empty title="No meetings yet" action={isManager && <Link href="/upload" className={btn.primary}>Add a meeting</Link>}>Paste a transcript, upload a recording, or meet inside Helm.</Empty>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {meetings.slice(0, limit).map((m) => {
            const own = found.filter((i) => i.meeting_id === m.id && i.review_state === "auto");
            const tasks = own.filter((i) => i.type === "action_item");
            const done = tasks.filter((i) => i.status === "done").length;
            const people = [...new Set(own.map((i) => i.owner).filter((o): o is string => !!o))];
            const date = new Date(m.date || m.created_at);
            return (
              <li key={m.id}>
                <Link href={`/meetings/${m.id}`} className="group grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-5 gap-y-2 px-2 py-4 hover:bg-panel sm:grid-cols-[3.5rem_minmax(0,1fr)_6rem_10rem]">
                  <span className="text-center leading-none"><span className="block text-2xl font-semibold text-ink">{date.getDate()}</span><span className="mt-1 block text-sm text-soft">{date.toLocaleDateString("en-IN", { month: "short" })}</span></span>
                  <span className="min-w-0"><span className="block truncate text-lg font-medium text-ink group-hover:underline">{m.title}</span><span className="text-sm text-soft">{own.length - tasks.length} {own.length - tasks.length === 1 ? "decision" : "decisions"}{m.source_type === "live" ? ", recorded in Helm" : ""}</span></span>
                  <span className="hidden -space-x-1.5 sm:flex" aria-label={people.join(", ")}>{people.slice(0, 4).map((p) => <span key={p} className="rounded-full ring-2 ring-page"><Avatar name={p} size={28} /></span>)}</span>
                  <span className="col-start-2 text-sm text-soft sm:col-start-4">
                    {tasks.length === 0 ? "No tasks" : <>{done} of {tasks.length} tasks done<span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-fill"><span className="block h-full rounded-full bg-ok" style={{ width: `${(done / tasks.length) * 100}%` }} /></span></>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {meetings && meetings.length > limit && <button onClick={() => setLimit(limit + SHOW)} className={`${btn.second} mt-5`}>Show older meetings</button>}

      {mode && (
        <Dialog title={mode === "now" ? "Meet now" : "Schedule a meeting"} onClose={() => !busy && setMode(null)}>
          <form onSubmit={create} className="space-y-4">
            <label className="block text-sm font-medium text-ink">What is it about?<input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Sponsor catch-up" className={`${field} mt-1.5`} /></label>
            {mode === "later" && <label className="block text-sm font-medium text-ink">When?<input required type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} className={`${field} mt-1.5`} /></label>}
            {problem && <Problem>{problem}</Problem>}
            <button disabled={busy} className={`${btn.primary} w-full`}>{busy ? "One moment..." : mode === "now" ? "Open the room" : "Schedule"}</button>
          </form>
        </Dialog>
      )}
      {toast && <Toast>{toast}</Toast>}
    </Page>
  );
}
