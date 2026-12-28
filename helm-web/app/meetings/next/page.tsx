"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { buildOpener, openerText, shortDate, type Clash, type Line, type Opener, type OpenerItem, type OpenerMeeting } from "@/lib/opener";

function Group({ title, note, color, rows }: { title: string; note?: string; color: string; rows: Line[] }) {
  if (!rows.length) return null;
  return (
    <section className="border-t border-slate-800 py-5">
      <h2 className="flex items-baseline gap-2 font-display text-base font-semibold text-white">
        <span className="h-2 w-2 shrink-0 self-center rounded-full" style={{ background: color }} aria-hidden />
        {title} <span className="font-mono text-sm font-normal text-slate-400">{rows.length}</span>
      </h2>
      {note && <p className="mt-0.5 text-sm text-slate-400">{note}</p>}
      <ul className="mt-3 space-y-3">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/items/${r.id}`} className="block text-sm leading-relaxed text-slate-100 hover:underline">
              {r.text}
            </Link>
            <p className="text-xs text-slate-400">{[r.owner ?? "No owner", r.note].filter(Boolean).join(" · ")}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function NextMeetingPage() {
  const [opener, setOpener] = useState<Opener | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    (async () => {
      const [items, meetings, clashes] = await Promise.all([
        supabase.from("items").select("id, text, type, owner, status, review_state, deadline_iso, depends_on, meeting_id, project_id"),
        supabase.from("meetings").select("id, title, date, project_id"),
        supabase.from("contradictions").select("item_a_id, item_b_id, description"),
      ]);
      const failed = items.error ?? meetings.error ?? clashes.error;
      if (failed) return setError(failed.message);
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      setOpener(buildOpener(items.data as OpenerItem[], meetings.data as OpenerMeeting[], clashes.data as Clash[], today));
    })();
  }, []);

  async function copy() {
    if (!opener) return;
    try {
      await navigator.clipboard.writeText(openerText(opener));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Your browser blocked copying. Select the text and copy it instead.");
    }
  }

  const tasks = opener ? opener.overdue.length + opener.blocked.length + opener.open.length + opener.done.length : 0;
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-6">
      <Link href="/meetings" className="text-sm text-slate-400 hover:text-white">← All meetings</Link>
      <div className="mb-5 mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Open your next meeting</h1>
          <p className="mt-1 text-sm text-slate-400">
            {opener ? `What the team agreed, and where it stands since "${opener.meeting.title}" on ${shortDate(opener.meeting.date)}.` : "What the team agreed, and where it stands."}
          </p>
        </div>
        {opener && tasks > 0 && (
          <button onClick={copy} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500">
            {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
            {copied ? "Copied" : "Copy for WhatsApp"}
          </button>
        )}
      </div>
      {error && <p className="mb-4 rounded-xl border border-red-800 bg-red-950 px-4 py-3 text-sm text-red-200">{error}</p>}
      {opener === undefined && !error && <div className="h-64 animate-pulse rounded-xl bg-slate-900" />}
      {(opener === null || (opener && tasks === 0)) && (
        <p className="border-t border-slate-800 py-10 text-center text-sm text-slate-400">
          Nothing to carry forward yet. After your first meeting, this page shows what was promised.
        </p>
      )}
      {opener && tasks > 0 && (
        <>
          <Group title="Late" note="Start here." color="var(--danger)" rows={opener.overdue} />
          <Group title="Stuck" note="These can't move until something else is finished." color="var(--warning)" rows={opener.blocked} />
          <Group title="Still open" color="var(--info)" rows={opener.open} />
          <Group title="Done since last time" color="var(--success)" rows={opener.done} />
          {opener.changed.length > 0 && (
            <Group title="Decisions that changed" note="Make sure everyone knows." color="var(--accent)" rows={opener.changed.map((c) => ({ ...c, owner: "Decision", note: null }))} />
          )}
          {opener.toReview > 0 && (
            <p className="border-t border-slate-800 pt-4 text-sm text-slate-400">
              {opener.toReview} more {opener.toReview === 1 ? "item is" : "items are"} waiting for the lead to review, so {opener.toReview === 1 ? "it isn't" : "they aren't"} shown here.
            </p>
          )}
        </>
      )}
    </div>
  );
}
