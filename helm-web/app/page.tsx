"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, GitCompareArrows, MailCheck, RefreshCw, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";
import { supabase } from "@/lib/supabase";
import InsightCard, { type Insight } from "./components/dashboard/InsightCard";
import Listen from "./components/dashboard/Listen";
import MemberHome, { greeting } from "./components/dashboard/MemberHome";
import Week from "./components/dashboard/Week";
import type { Item, Meeting } from "./components/types";
import { Avatar, btn, Due, Empty, isLate, Loading, niceDate, Page, Problem, Said, Toast } from "./components/ui";
import { PROJECT_ID } from "./lib/project";
import { useRole } from "./lib/useRole";

type Data = { items: Item[]; meetings: Meeting[]; changes: number; followups: number };
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function Home() {
  const { name, isManager, loading } = useRole();
  const [mine, setMine] = useState(false);
  if (loading) return <Page title=""><Loading /></Page>;
  const toggle = isManager && (
    <div role="group" aria-label="Whose work" className="inline-flex rounded-full bg-panel p-1 text-sm font-semibold">
      {[["Team", false], ["Just me", true]].map(([label, v]) => (
        <button key={String(label)} onClick={() => setMine(v as boolean)} aria-pressed={mine === v} className={`rounded-full px-3.5 py-1.5 ${mine === v ? "bg-page text-ink shadow-sm" : "text-soft hover:text-ink"}`}>{label}</button>
      ))}
    </div>
  );
  return isManager && !mine ? <LeadHome name={name} toggle={toggle} /> : <MemberHome userName={name} toggle={toggle} />;
}

/** The lead's page: what to fix first, what is waiting, then the week and the team. */
function LeadHome({ name, toggle }: { name: string; toggle: React.ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState("");

  const say = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 5000);
  };

  const load = useCallback(async () => {
    const [items, meetings, changes, followups] = await Promise.all([
      supabase.from("items").select("*").order("created_at", { ascending: false }),
      supabase.from("meetings").select("*").order("date", { ascending: false }),
      supabase.from("contradictions").select("id", { count: "exact", head: true }),
      supabase.from("escalation_logs").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]);
    if (items.error || meetings.error) return setError("Could not load your workspace.");
    setError("");
    setData({ items: items.data as Item[], meetings: meetings.data as Meeting[], changes: changes.count ?? 0, followups: followups.count ?? 0 });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // Slower, so the page does not wait for it.
    apiFetch(`/api/dashboard/insights?project_id=${PROJECT_ID}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const href: Record<string, string> = { decision_velocity: "/meetings", recurring_blocker: "/items", commitment_drift: "/items", meeting_roi: "/reports" };
      setInsights((d?.insights ?? d?.signals ?? []).map((s: { type: string; title: string; description: string; action_label?: string }, i: number) => ({ id: s.type ?? String(i), text: `${s.title}. ${s.description}`, actionLabel: s.action_label, actionHref: href[s.type] ?? "/items" })));
    }).catch(() => {});
  }, [load]);

  async function checkDates() {
    setBusy("scan");
    try {
      const res = await apiFetch("/api/risk-scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      const changed = d.transitions?.length ?? 0, drafted = d.drafted?.length ?? 0;
      say("ok", `Checked every deadline. ${changed ? `${count(changed, "task")} changed` : "Nothing changed"}${drafted ? `, and ${count(drafted, "follow-up is", "follow-ups are")} ready for you` : ""}.`);
      load();
    } catch {
      say("err", "Could not check the deadlines. Please try again.");
    } finally {
      setBusy("");
    }
  }

  async function nudge(item: Item) {
    setBusy(item.id);
    try {
      const res = await apiFetch("/api/followup/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ item_id: item.id }) });
      const d = await res.json();
      if (!d.escalation_id) throw new Error(d.error);
      say("ok", `A message to ${d.owner ?? item.owner} is ready in Follow-ups.`);
      load();
    } catch (e) {
      say("err", e instanceof Error && e.message ? e.message : "Could not write the message. Please try again.");
    } finally {
      setBusy("");
    }
  }

  const title = `${greeting()}, ${name.split(" ")[0] || "there"}`;
  if (error) return <Page title={title} actions={toggle}><Problem retry={load}>{error}</Problem></Page>;
  if (!data) return <Page title={title} actions={toggle} wide><Loading /></Page>;
  if (!data.meetings.length) {
    return <Page title={title} intro="Your workspace is ready."><Empty title="Add your first meeting" action={<Link href="/upload" className={btn.primary}>Add a meeting</Link>}>Paste what was said or upload a recording. Helm finds the tasks and decisions, and shows the words behind each one.</Empty></Page>;
  }

  const tasks = data.items.filter((i) => i.type === "action_item" && i.review_state === "auto");
  const live = tasks.filter((i) => i.status !== "done");
  const late = live.filter(isLate).sort((a, b) => a.deadline_iso!.localeCompare(b.deadline_iso!));
  const stuck = live.filter((i) => i.status === "blocked");
  const toCheck = data.items.filter((i) => ["pending_review", "quarantined"].includes(i.review_state)).length;
  const holding = (id: string) => stuck.filter((s) => s.depends_on?.includes(id));
  // The task most others wait for; otherwise the one that has been late longest.
  const first = [...live].sort((a, b) => holding(b.id).length - holding(a.id).length || Number(isLate(b)) - Number(isLate(a)) || (a.deadline_iso ?? "9").localeCompare(b.deadline_iso ?? "9"))[0];
  const held = first ? holding(first.id) : [];
  const start = first && (held.length || isLate(first) || first.status === "at_risk") ? first : null;
  const meetingOf = new Map(data.meetings.map((m) => [m.id, m]));

  const intro = !live.length ? "Everything your team promised is done." :
    `${count(live.length, "task is", "tasks are")} open. ${[late.length && `${late.length} late`, stuck.length && `${stuck.length} stuck`].filter(Boolean).join(" and ") || "All on track"}.`;
  const spoken = `${title}. ${intro} ${start ? `Start with this: ${start.text}` : ""} ${toCheck ? `${count(toCheck, "note needs", "notes need")} checking.` : ""} ${data.followups ? `${count(data.followups, "follow-up is", "follow-ups are")} waiting for your approval.` : ""}`;

  const waiting = [
    { n: toCheck, href: "/review", icon: ShieldCheck, label: "to check", hint: "Helm was not sure about these" },
    { n: data.followups, href: "/followups", icon: MailCheck, label: data.followups === 1 ? "follow-up to approve" : "follow-ups to approve", hint: "Written, not sent" },
    { n: data.changes, href: "/decisions", icon: GitCompareArrows, label: data.changes === 1 ? "decision changed" : "decisions changed", hint: "Make sure everyone knows" },
  ];
  const people = [...new Set(live.map((i) => i.owner).filter((o): o is string => !!o))].map((who) => {
    const own = live.filter((i) => i.owner === who);
    const l = own.filter(isLate).length, s = own.filter((i) => i.status === "blocked" && !isLate(i)).length;
    return { who, late: l, stuck: s, fine: own.length - l - s, total: own.length };
  }).sort((a, b) => b.late - a.late || b.total - a.total);
  const most = Math.max(1, ...people.map((p) => p.total));

  return (
    <Page wide title={title} intro={intro} actions={<><Listen text={spoken} />{toggle}</>}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section className="flex flex-col rounded-2xl bg-night p-6 text-paper md:p-7">
          {start ? (
            <>
              <h2 className="text-[#c6cfea]">Start here</h2>
              <Link href={`/items/${start.id}`} className="mt-1.5 text-2xl leading-snug font-semibold hover:underline md:text-[1.7rem]">{start.text}</Link>
              <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[#c6cfea]">
                <span className="inline-flex items-center gap-2"><Avatar name={start.owner} size={24} />{start.owner ?? "No owner"}</span>
                <span className="[&_*]:text-[#ffb3ac]"><Due item={start} /></span>
              </p>
              {start.source_quote && <p className="mt-4"><Said>{start.source_quote}</Said><span className="ml-3 text-sm text-[#a9b4d6]">{meetingOf.get(start.meeting_id)?.title}</span></p>}
              {held.length > 0 && (
                <div className="mt-5">
                  <p className="text-[#c6cfea]">{count(held.length, "task is", "tasks are")} waiting for it:</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {held.map((h) => <li key={h.id} className="max-w-full"><Link href={`/items/${h.id}`} className="flex items-center gap-2 rounded-lg bg-paper/10 px-3 py-2 text-sm hover:bg-paper/20"><Avatar name={h.owner} size={20} /><span className="line-clamp-2">{h.text}</span></Link></li>)}
                  </ul>
                </div>
              )}
              <div className="mt-auto flex flex-wrap gap-2 pt-6">
                <button onClick={() => nudge(start)} disabled={!!busy} className={`${btn.primary} !bg-paper !text-ink hover:!bg-[#dfe6ff]`}>{busy === start.id ? "Writing..." : `Write a follow-up${start.owner ? ` to ${start.owner}` : ""}`}</button>
                <Link href={`/items/${start.id}`} className={`${btn.quiet} !text-paper hover:!bg-paper/10`}>Open the task</Link>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-2xl font-semibold">Nothing is late or stuck</h2>
              <p className="mt-2 max-w-[44ch] text-[#c6cfea]">Good moment to get the next meeting ready.</p>
              <div className="mt-auto pt-6"><Link href="/meetings/next" className={`${btn.primary} !bg-paper !text-ink hover:!bg-[#dfe6ff]`}>Get the opener</Link></div>
            </>
          )}
        </section>

        <section className="rounded-2xl bg-panel p-3">
          <h2 className="px-3 pt-3 pb-1 text-lg font-semibold text-ink">Waiting for you</h2>
          <ul>
            {waiting.map((w) => (
              <li key={w.href}>
                <Link href={w.href} className="group flex items-center gap-4 rounded-xl px-3 py-3.5 hover:bg-page">
                  <w.icon size={22} className={w.n ? "text-brand" : "text-soft"} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className={`block ${w.n ? "font-semibold text-ink" : "text-soft"}`}>{w.n || (w.label === "to check" ? "Nothing" : "No")} {w.label}</span>
                    {w.n > 0 && <span className="block text-sm text-soft">{w.hint}</span>}
                  </span>
                  <ArrowRight size={18} className="text-soft opacity-0 group-hover:opacity-100" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/meetings/next" className="mx-3 mt-1 mb-2 block border-t border-line pt-3.5 text-sm font-semibold text-brand hover:underline">Get the opener for your next meeting</Link>
        </section>
      </div>

      <section className="mt-10">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold text-ink">The next seven days</h2>
          <button onClick={checkDates} disabled={!!busy} className={btn.quiet}><RefreshCw size={16} className={busy === "scan" ? "animate-spin" : ""} aria-hidden />{busy === "scan" ? "Checking..." : "Check deadlines now"}</button>
        </div>
        <Week tasks={tasks} />
      </section>

      <div className="mt-10 grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section>
          <h2 className="text-xl font-semibold text-ink">Who has what</h2>
          {people.length === 0 && <p className="mt-2 text-soft">No open tasks.</p>}
          <ul className="mt-3 space-y-1">
            {people.map((p) => (
              <li key={p.who}>
                <Link href={`/items?who=${encodeURIComponent(p.who)}`} className="grid grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 rounded-lg px-2 py-2.5 hover:bg-panel sm:grid-cols-[8.5rem_minmax(0,1fr)_12rem]">
                  <span className="flex items-center gap-2 font-medium text-ink"><Avatar name={p.who} />{p.who}</span>
                  <span aria-hidden className="flex h-3 gap-0.5">
                    {([["bg-bad", p.late], ["bg-[#e39a1c]", p.stuck], ["bg-[#8fa8f7]", p.fine]] as const).map(([c, n]) => n > 0 && <span key={c} className={`rounded-sm ${c}`} style={{ width: `${(n / most) * 100}%` }} />)}
                  </span>
                  <span className="col-start-2 text-sm text-soft sm:col-start-3">{[p.late && `${p.late} late`, p.stuck && `${p.stuck} stuck`, p.fine && `${p.fine} on track`].filter(Boolean).join(", ")}</span>
                </Link>
              </li>
            ))}
          </ul>
          {insights.length > 0 && (
            <div className="mt-8">
              <h2 className="text-xl font-semibold text-ink">Patterns Helm noticed</h2>
              <div className="mt-3 space-y-2">{insights.map((i) => <InsightCard key={i.id} insight={i} />)}</div>
            </div>
          )}
        </section>
        <section>
          <h2 className="text-xl font-semibold text-ink">Recent meetings</h2>
          <ul className="mt-2 divide-y divide-line">
            {data.meetings.slice(0, 4).map((m) => {
              const found = data.items.filter((i) => i.meeting_id === m.id);
              return (
                <li key={m.id}><Link href={`/meetings/${m.id}`} className="group block py-3">
                  <span className="font-medium text-ink group-hover:underline">{m.title}</span>
                  <span className="block text-sm text-soft">{niceDate(m.date || m.created_at)}, {count(found.filter((i) => i.type === "action_item").length, "task")}, {count(found.filter((i) => i.type === "decision").length, "decision")}</span>
                </Link></li>
              );
            })}
          </ul>
        </section>
      </div>
      {toast && <Toast kind={toast.kind}>{toast.text}</Toast>}
    </Page>
  );
}
