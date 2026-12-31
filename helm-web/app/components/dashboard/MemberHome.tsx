"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/app/lib/apiFetch";
import { supabase } from "@/lib/supabase";
import type { Item, Meeting } from "../types";
import { daysTo, Empty, isLate, Loading, niceDate, Page, Problem } from "../ui";
import TaskRow from "./TaskRow";
import { useRole } from "../../lib/useRole";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};
export { greeting };

/** One person's work, most urgent first. */
export default function MemberHome({ userName, toggle }: { userName: string; toggle?: React.ReactNode }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [blockers, setBlockers] = useState<Map<string, string>>(new Map());
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [freed, setFreed] = useState<{ id: string; text: string; owner: string | null }[]>([]);
  const [error, setError] = useState("");
  const { loading } = useRole();

  const load = useCallback(async () => {
    if (!userName) {
      if (!loading) { setError("Could not load your profile. Reload the page to try again."); setItems([]); }
      return;
    }
    const [mine, recent] = await Promise.all([
      supabase.from("items").select("*").eq("type", "action_item").eq("review_state", "auto").ilike("owner", userName).order("deadline_iso", { ascending: true, nullsFirst: false }),
      supabase.from("meetings").select("*").order("date", { ascending: false }).limit(4),
    ]);
    if (mine.error) { setError("Could not load your tasks."); setItems([]); return; }
    const list = (mine.data ?? []) as Item[];
    const ids = [...new Set(list.flatMap((i) => i.depends_on ?? []))];
    if (ids.length) {
      const { data } = await supabase.from("items").select("id, text, status").in("id", ids);
      setBlockers(new Map((data ?? []).filter((d) => d.status !== "done").map((d) => [d.id, d.text])));
    }
    setError("");
    setItems(list);
    setMeetings((recent.data ?? []) as Meeting[]);
  }, [userName, loading]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function markDone(id: string) {
    setItems((all) => all && all.map((i) => (i.id === id ? { ...i, status: "done" } : i)));
    try {
      const res = await apiFetch(`/api/items/${id}/complete`, { method: "POST" });
      if (!res.ok) throw new Error();
      const released: typeof freed = (await res.json()).released ?? [];
      setFreed((f) => [...f, ...released]);
      setItems((all) => all && all.map((i) => (released.some((r) => r.id === i.id) ? { ...i, status: "open" } : i)));
    } catch {
      setError("That was not saved. Please try again.");
      load();
    }
  }

  const waitingFor = (i: Item) => i.status === "blocked" ? (i.depends_on ?? []).map((d) => blockers.get(d)).find(Boolean) ?? i.dependency_hints?.[0] : undefined;
  const list = items ?? [];
  const live = list.filter((i) => i.status !== "done");
  const stuck = live.filter((i) => i.status === "blocked");
  const free = live.filter((i) => i.status !== "blocked");
  const groups: [string, Item[]][] = [
    ["Late", free.filter(isLate)],
    ["This week", free.filter((i) => i.deadline_iso && !isLate(i) && daysTo(i.deadline_iso) <= 7)],
    ["Later", free.filter((i) => !i.deadline_iso || daysTo(i.deadline_iso) > 7)],
    ["Waiting for someone", stuck],
  ];
  const done = list.filter((i) => i.status === "done");
  const late = groups[0][1].length, soon = groups[1][1].length;
  const intro = !live.length ? "Nothing is waiting for you." : `You have ${live.length} open ${live.length === 1 ? "task" : "tasks"}${late ? `, ${late} of them late` : soon ? `, ${soon} due this week` : ""}.`;

  return (
    <Page title={`${greeting()}, ${userName.split(" ")[0] || "there"}`} intro={items ? intro : undefined} actions={toggle}>
      {error && <div className="mb-5"><Problem retry={load}>{error}</Problem></div>}
      {items === null ? <Loading /> : (
        <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div>
            {freed.length > 0 && (
              <div role="status" className="mb-6 rounded-xl bg-ok-tint px-4 py-3 text-ok">
                <p className="font-semibold">Nice work. That freed up:</p>
                {freed.map((f) => <p key={f.id} className="text-sm">{f.text}{f.owner ? ` (${f.owner})` : ""}</p>)}
              </div>
            )}
            {list.length === 0 && !error && <Empty title="No tasks yet">When someone gives you a task in a meeting, it shows up here with the exact words.</Empty>}
            {groups.filter(([, g]) => g.length).map(([name, g]) => (
              <section key={name} className="mb-8">
                <h2 className={`text-lg font-semibold ${name === "Late" ? "text-bad" : "text-ink"}`}>{name}</h2>
                <ul className="divide-y divide-line">{g.map((i) => <TaskRow key={i.id} item={i} onDone={markDone} waitingFor={waitingFor(i)} showOwner={false} quote />)}</ul>
              </section>
            ))}
            {done.length > 0 && (
              <details>
                <summary className="text-sm font-medium text-soft hover:text-ink">Done ({done.length})</summary>
                <ul className="divide-y divide-line">{done.map((i) => <TaskRow key={i.id} item={i} onDone={markDone} showOwner={false} />)}</ul>
              </details>
            )}
          </div>
          <section>
            <h2 className="text-lg font-semibold text-ink">Recent meetings</h2>
            <ul className="mt-2 divide-y divide-line">
              {meetings.map((m) => (
                <li key={m.id}><Link href={`/meetings/${m.id}`} className="group block py-2.5"><span className="font-medium text-ink group-hover:underline">{m.title}</span><span className="block text-sm text-soft">{niceDate(m.date || m.created_at)}</span></Link></li>
              ))}
            </ul>
            {meetings.length === 0 && <p className="mt-2 text-sm text-soft">No meetings yet.</p>}
          </section>
        </div>
      )}
    </Page>
  );
}
