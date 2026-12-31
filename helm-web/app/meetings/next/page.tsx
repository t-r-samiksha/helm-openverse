"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { btn, Empty, Loading, Page, Problem, Who } from "../../components/ui";
import { useRole } from "../../lib/useRole";
import { buildOpener, openerText, shortDate, type Clash, type Line, type Opener, type OpenerItem, type OpenerMeeting } from "@/lib/opener";

function Group({ title, note, look, rows }: { title: string; note?: string; look: string; rows: Line[] }) {
  if (!rows.length) return null;
  return (
    <section className="grid gap-x-8 gap-y-3 border-t border-line py-6 md:grid-cols-[13rem_1fr]">
      <div>
        <h2 className={`text-lg font-semibold ${look}`}>{rows.length} {title}</h2>
        {note && <p className="text-sm text-soft">{note}</p>}
      </div>
      <ul className="space-y-4">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/items/${r.id}`} className="font-medium text-ink hover:underline">{r.text}</Link>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-soft">
              {r.owner !== "Decision" && <Who name={r.owner} />}
              {r.note && <span>{r.note[0].toUpperCase() + r.note.slice(1)}</span>}
            </p>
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
  const { isManager } = useRole();

  useEffect(() => {
    (async () => {
      const [items, meetings, clashes] = await Promise.all([
        supabase.from("items").select("id, text, type, owner, status, review_state, deadline_iso, depends_on, meeting_id, project_id"),
        supabase.from("meetings").select("id, title, date, project_id"),
        supabase.from("contradictions").select("item_a_id, item_b_id, description"),
      ]);
      const failed = items.error ?? meetings.error ?? clashes.error;
      if (failed) return setError("Could not load your meetings. Please refresh the page.");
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
  const review = opener?.toReview ?? 0;
  return (
    <Page title="Open your next meeting" back={{ href: "/meetings", label: "Meetings" }}
      intro={opener ? `Read this out first. It is everything that is still open since ${opener.meeting.title} on ${shortDate(opener.meeting.date)}.` : "What the team agreed, and where it stands."}
      actions={opener && tasks > 0 && <button onClick={copy} className={btn.primary}>{copied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />}{copied ? "Copied" : "Copy for WhatsApp"}</button>}>
      {error && <div className="mb-5"><Problem>{error}</Problem></div>}
      {opener === undefined && !error && <Loading />}
      {(opener === null || (opener && tasks === 0)) && <Empty title="Nothing to carry forward" action={isManager && <Link href="/upload" className={btn.primary}>Add a meeting</Link>}>After your first meeting, this page shows what was promised.</Empty>}
      {opener && tasks > 0 && (
        <>
          <Group title="late" note="Start here." look="text-bad" rows={opener.overdue} />
          <Group title="stuck" note="Waiting for something else to be finished." look="text-warn" rows={opener.blocked} />
          <Group title="still open" look="text-ink" rows={opener.open} />
          <Group title="done since last time" look="text-ok" rows={opener.done} />
          <Group title={opener.changed.length === 1 ? "decision changed" : "decisions changed"} note="Make sure everyone knows." look="text-ink" rows={opener.changed.map((c) => ({ ...c, owner: "Decision", note: null }))} />
          {review > 0 && <p className="border-t border-line pt-5 text-soft">{review} more {review === 1 ? "is" : "are"} waiting for the lead to check, so {review === 1 ? "it isn't" : "they aren't"} shown here.</p>}
        </>
      )}
    </Page>
  );
}
