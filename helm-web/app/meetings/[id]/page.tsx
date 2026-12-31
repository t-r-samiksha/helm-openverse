"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Check, Quote } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";
import { supabase } from "@/lib/supabase";
import Transcript, { lineOf, linesOf } from "../../components/meetings/Transcript";
import StatusPill from "../../components/StatusPill";
import type { Item } from "../../components/types";
import { btn, Due, Empty, Loading, niceDate, Page, Problem, Toast, Who } from "../../components/ui";
import { useRole } from "../../lib/useRole";

type Meeting = { id: string; title: string; date: string; transcript_text: string | null };
const BACK = { href: "/meetings", label: "Meetings" };

/** The conversation on the left, what came out of it on the right. Picking one shows the other. */
export default function MeetingPage() {
  const id = useParams().id as string;
  const { name, isManager } = useRole();
  const [meeting, setMeeting] = useState<Meeting | null | undefined>();
  const [items, setItems] = useState<Item[]>([]);
  const [offline, setOffline] = useState(false);
  const [active, setActive] = useState(-1);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(() => {
    Promise.all([
      supabase.from("meetings").select("*").eq("id", id).maybeSingle(),
      supabase.from("items").select("*").eq("meeting_id", id).order("source_timestamp", { ascending: true, nullsFirst: false }),
    ]).then(([m, i]) => {
      setOffline(!!m.error || !!i.error);
      setItems((i.data as Item[]) ?? []);
      setMeeting(m.data as Meeting | null);
    });
  }, [id]);
  useEffect(load, [load]);

  const lines = useMemo(() => linesOf(meeting?.transcript_text ?? ""), [meeting]);
  const lineFor = useMemo(() => new Map(items.map((i) => [i.id, lineOf(lines, i.source_quote)])), [items, lines]);
  const quotes = useMemo(() => new Map(items.map((i): [number, string] => [lineFor.get(i.id) ?? -1, i.source_quote ?? ""]).filter(([n]) => n >= 0)), [items, lineFor]);

  function pick(line: number) {
    setActive(line);
    const item = items.find((i) => lineFor.get(i.id) === line);
    if (item) document.getElementById(`item-${item.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  async function done(item: Item) {
    const res = await apiFetch(`/api/items/${item.id}/complete`, { method: "POST" }).catch(() => null);
    const freed: { id: string }[] = res?.ok ? (await res.json()).released ?? [] : [];
    if (res?.ok) setItems((all) => all.map((i) => (i.id === item.id ? { ...i, status: "done" } : freed.some((f) => f.id === i.id) ? { ...i, status: "open" } : i)));
    setToast(res?.ok ? { kind: "ok", text: freed.length ? `Done. ${freed.length} waiting ${freed.length === 1 ? "task is" : "tasks are"} free to start.` : "Marked as done." } : { kind: "err", text: "That was not saved. Please try again." });
    setTimeout(() => setToast(null), 4000);
  }

  if (meeting === undefined) return <Page title="" back={BACK} wide><Loading /></Page>;
  if (offline) return <Page title="Meeting" back={BACK}><Problem retry={load}>Could not load this meeting. Check your connection.</Problem></Page>;
  if (!meeting) return <Page title="Meeting not found" back={BACK}><Empty title="This meeting is not in your workspace" /></Page>;

  const trusted = items.filter((i) => i.review_state === "auto");
  const tasks = trusted.filter((i) => i.type === "action_item");
  const decisions = trusted.filter((i) => i.type === "decision");
  const doubtful = items.length - trusted.length;

  const row = (i: Item) => {
    const line = lineFor.get(i.id) ?? -1;
    const on = active >= 0 && line === active;
    return (
      <li key={i.id} id={`item-${i.id}`} className={`rounded-xl px-4 py-3.5 ${on ? "ring-2 ring-brand" : "ring-1 ring-line"}`}>
        <div className="flex items-start justify-between gap-3">
          <Link href={`/items/${i.id}`} className={`font-medium hover:underline ${i.status === "done" ? "text-soft line-through" : "text-ink"}`}>{i.text}</Link>
          {i.type === "action_item" && i.status !== "open" && <StatusPill status={i.status} />}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-soft">
          {i.type === "action_item" && <><Who name={i.owner} /><Due item={i} /></>}
          <span className="ml-auto flex gap-1">
            {line >= 0 && <button onClick={() => setActive(on ? -1 : line)} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium text-brand hover:bg-brand-tint"><Quote size={14} aria-hidden />{on ? "Hide" : "Show the words"}</button>}
            {i.type === "action_item" && i.status !== "done" && (isManager || i.owner?.toLowerCase() === name.toLowerCase()) && <button onClick={() => done(i)} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium text-ok hover:bg-ok-tint"><Check size={15} aria-hidden />Mark done</button>}
          </span>
        </div>
      </li>
    );
  };

  return (
    <Page wide back={BACK} title={meeting.title} intro={`${niceDate(meeting.date)}. ${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} and ${decisions.length} ${decisions.length === 1 ? "decision" : "decisions"} came out of it.`}
      actions={<Link href="/meetings/next" className={btn.second}>Get the next opener</Link>}>
      <div className="grid items-start gap-8 lg:grid-cols-2">
        <section aria-label="What was said" className="lg:sticky lg:top-6">
          <h2 className="mb-3 text-lg font-semibold text-ink">What was said</h2>
          {lines.length ? <Transcript lines={lines} quotes={quotes} active={active} onPick={pick} /> : <p className="text-soft">There is no transcript for this meeting.</p>}
        </section>
        <section aria-label="What came out of it">
          {tasks.length > 0 && <><h2 className="mb-3 text-lg font-semibold text-ink">Tasks</h2><ul className="space-y-2.5">{tasks.map(row)}</ul></>}
          {decisions.length > 0 && <><h2 className="mt-8 mb-3 text-lg font-semibold text-ink">Decisions</h2><ul className="space-y-2.5">{decisions.map(row)}</ul></>}
          {trusted.length === 0 && <Empty title="Nothing on the board from this one">{doubtful ? "Helm found a few notes but was not sure about them." : "Helm found no tasks or decisions."}</Empty>}
          {doubtful > 0 && <p className="mt-6 rounded-xl bg-warn-tint px-4 py-3 text-sm text-ink">{doubtful} {doubtful === 1 ? "note was" : "notes were"} held back because Helm was not sure.{isManager && <> <Link href="/review" className="font-semibold text-brand hover:underline">Check {doubtful === 1 ? "it" : "them"}</Link></>}</p>}
        </section>
      </div>
      {toast && <Toast kind={toast.kind}>{toast.text}</Toast>}
    </Page>
  );
}
