"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import ContradictionAlert from "../components/decisions/ContradictionAlert";
import type { Item, Meeting } from "../components/types";
import { Empty, Loading, niceDate, Page, Problem, Said } from "../components/ui";

type Contradiction = { id: string; item_a_id: string; item_b_id: string; description?: string; explanation?: string };

export default function DecisionsPage() {
  const [decisions, setDecisions] = useState<Item[] | null>(null);
  const [meetings, setMeetings] = useState<Map<string, Meeting>>(new Map());
  const [changes, setChanges] = useState<Contradiction[]>([]);
  const [error, setError] = useState(false);

  async function load() {
    const [d, m, c] = await Promise.all([
      supabase.from("items").select("*").eq("type", "decision").eq("review_state", "auto"),
      supabase.from("meetings").select("*").order("date", { ascending: false }),
      supabase.from("contradictions").select("*").order("detected_at", { ascending: false }),
    ]);
    setError(!!d.error);
    setDecisions((d.data as Item[]) ?? []);
    setMeetings(new Map(((m.data as Meeting[]) ?? []).map((x) => [x.id, x])));
    setChanges((c.data as Contradiction[]) ?? []);
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const byId = new Map((decisions ?? []).map((d) => [d.id, d]));
  // A decision is old news once a later one replaced it.
  const replacedBy = new Map((decisions ?? []).filter((d) => d.supersedes_id).map((d) => [d.supersedes_id!, d]));
  const side = (id: string) => {
    const d = byId.get(id), m = d && meetings.get(d.meeting_id);
    return { id, text: d?.text, quote: d?.source_quote, meetingTitle: m?.title, meetingDate: m?.date };
  };
  const groups = [...meetings.values()].map((m) => ({ m, list: (decisions ?? []).filter((d) => d.meeting_id === m.id) })).filter((g) => g.list.length);

  return (
    <Page title="Decisions" intro="What your team agreed, and what replaced it.">
      {error ? <Problem retry={load}>Could not load the decisions.</Problem> : decisions === null ? <Loading /> : (
        <>
          {changes.length > 0 && (
            <section className="mb-12">
              <h2 className="mb-3 text-xl font-semibold text-ink">Changed along the way</h2>
              <div className="space-y-4">
                {changes.map((c) => <ContradictionAlert key={c.id} description={c.description ?? c.explanation ?? "These two do not agree."} before={side(c.item_a_id)} now={side(c.item_b_id)} />)}
              </div>
            </section>
          )}
          {decisions.length === 0 && <Empty title="No decisions yet">When your team agrees on something in a meeting, it is kept here with the exact words.</Empty>}
          {groups.map(({ m, list }) => (
            <section key={m.id} className="grid gap-x-10 border-t border-line py-6 md:grid-cols-[11rem_minmax(0,1fr)]">
              <div className="mb-2">
                <h2 className="font-semibold text-ink"><Link href={`/meetings/${m.id}`} className="hover:underline">{m.title}</Link></h2>
                <p className="text-sm text-soft">{niceDate(m.date)}</p>
              </div>
              <ul className="space-y-6">
                {list.map((d) => {
                  const newer = replacedBy.get(d.id);
                  return (
                    <li key={d.id}>
                      <Link href={`/items/${d.id}`} className={`text-[1.0625rem] font-medium hover:underline ${newer ? "text-soft line-through" : "text-ink"}`}>{d.text}</Link>
                      {newer && <p className="mt-1 text-sm text-warn">Replaced: {newer.text}</p>}
                      {d.source_quote && <Said className="mt-1.5 block text-sm">{d.source_quote}</Said>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </Page>
  );
}
