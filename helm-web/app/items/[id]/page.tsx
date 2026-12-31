"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Check, Pencil, Send } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";
import { LANGUAGES } from "@/lib/language";
import { supabase } from "@/lib/supabase";
import SendTask from "../../components/items/SendTask";
import ProofPanel from "../../components/proof/ProofPanel";
import StatusPill from "../../components/StatusPill";
import { KANBAN_COLUMNS, type Item, type ItemStatus } from "../../components/types";
import { Avatar, btn, Dialog, Due, Empty, field, isLate, Loading, niceDate, Page, Problem, Toast, Who } from "../../components/ui";
import { useRole } from "../../lib/useRole";

type Linked = { id: string; text: string; status: string; owner: string | null };
const LINK = "id, text, status, owner";

/** One task or decision: the words behind it, the checks it passed, and what to do next. */
export default function ItemPage() {
  const id = useParams().id as string;
  const { name, isManager } = useRole();
  const [item, setItem] = useState<Item | null | undefined>();
  const [meeting, setMeeting] = useState<{ id: string; title: string } | null>(null);
  const [needs, setNeeds] = useState<Linked[]>([]);
  const [holds, setHolds] = useState<Linked[]>([]);
  const [older, setOlder] = useState<Linked | null>(null);
  const [change, setChange] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ text: "", owner: "", deadline_raw: "", status: "open" as ItemStatus });
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const [language, setLanguage] = useState("");
  const [draft, setDraft] = useState<{ to: string; text: string } | null>(null);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const say = (kind: "ok" | "err", text: string) => { setToast({ kind, text }); setTimeout(() => setToast(null), 5000); };

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("items").select("*").eq("id", id).maybeSingle();
    setOffline(!!error);
    const it = data as Item | null;
    if (!it) return setItem(null);
    const none = Promise.resolve({ data: null });
    const [m, dep, blocks, old, con] = await Promise.all([
      supabase.from("meetings").select("id, title").eq("id", it.meeting_id).maybeSingle(),
      it.depends_on?.length ? supabase.from("items").select(LINK).in("id", it.depends_on) : none,
      supabase.from("items").select(LINK).contains("depends_on", [it.id]),
      it.supersedes_id ? supabase.from("items").select(LINK).eq("id", it.supersedes_id).maybeSingle() : none,
      supabase.from("contradictions").select("*").or(`item_a_id.eq.${it.id},item_b_id.eq.${it.id}`).limit(1),
    ]);
    setMeeting(m.data);
    setNeeds((dep.data as Linked[] | null) ?? []);
    setHolds((blocks.data as Linked[] | null) ?? []);
    setOlder(old.data as Linked | null);
    const c = (con.data as { description?: string; explanation?: string }[] | null)?.[0];
    setChange(c ? c.description ?? c.explanation ?? "Another decision does not agree with this one." : null);
    setItem(it);
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (item === undefined) return <Page title=""><Loading /></Page>;
  const isTask = item?.type === "action_item";
  const back = isTask || !item ? { href: "/items", label: "Tasks" } : { href: "/decisions", label: "Decisions" };
  if (!item && offline) return <Page title="Task" back={back}><Problem retry={load}>Could not load this. Check your connection.</Problem></Page>;
  if (!item) return <Page title="Not found" back={back}><Empty title="This task is not in your workspace" /></Page>;

  function edit() {
    setForm({ text: item!.text, owner: item!.owner ?? "", deadline_raw: item!.deadline_raw ?? "", status: item!.status });
    setProblem("");
    setEditing(true);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy("save");
    // Finishing a task also frees the ones waiting for it, so it is a separate step.
    const finishing = form.status === "done" && item!.status !== "done";
    try {
      const res = await apiFetch(`/api/items/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: form.text.trim(), owner: form.owner.trim() || null, deadline_raw: form.deadline_raw.trim() || null, ...(!finishing && { status: form.status }) }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setEditing(false);
      if (finishing) return await done();
      say("ok", "Saved.");
      load();
    } catch (err) {
      setProblem(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setBusy("");
    }
  }
  async function done() {
    setBusy("done");
    const res = await apiFetch(`/api/items/${id}/complete`, { method: "POST" }).catch(() => null);
    setBusy("");
    if (!res?.ok) return say("err", "That was not saved. Please try again.");
    const freed: Linked[] = (await res.json()).released ?? [];
    say("ok", freed.length ? `Done. This freed up: ${freed.map((f) => f.text).join(" ")}` : "Marked as done.");
    load();
  }
  async function write() {
    setBusy("draft");
    try {
      const res = await apiFetch("/api/followup/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ item_id: id, language: language || undefined }) });
      const data = await res.json();
      if (!data.escalation_id) throw new Error(data.error);
      setDraft({ to: data.owner ?? item!.owner ?? "the owner", text: data.draft ?? data.message ?? "" });
    } catch (err) {
      say("err", err instanceof Error && err.message ? err.message : "Could not write the message. Please try again.");
    } finally {
      setBusy("");
    }
  }

  const open = item.status !== "done";
  const mine = item.owner?.toLowerCase() === name.toLowerCase();
  const pushy = isTask && isManager && open && (isLate(item) || item.status === "at_risk" || item.status === "blocked");
  const t = item.source_timestamp;
  const links = (list: Linked[]) => (
    <ul className="mt-1.5 space-y-1.5">
      {list.map((l) => <li key={l.id}><Link href={`/items/${l.id}`} className="flex items-start gap-2 rounded-lg bg-page p-2.5 text-sm text-ink hover:ring-2 hover:ring-brand"><Avatar name={l.owner} size={20} /><span className={l.status === "done" ? "text-soft line-through" : ""}>{l.text}</span></Link></li>)}
    </ul>
  );

  return (
    <Page back={back} title={<span className={`block max-w-[30ch] ${open ? "" : "text-soft line-through"}`}>{item.text}</span>}>
      <div className="-mt-3 mb-8 flex flex-wrap items-center gap-2">
        {isTask && open && (isManager || mine) && <button onClick={done} disabled={!!busy} className={btn.primary}><Check size={17} aria-hidden />{busy === "done" ? "Saving..." : "Mark as done"}</button>}
        {pushy && (
          <span className="inline-flex rounded-full bg-fill">
            <button onClick={write} disabled={!!busy} className={btn.second}><Send size={16} aria-hidden />{busy === "draft" ? "Writing..." : "Write a follow-up"}</button>
            <select aria-label="Language of the follow-up" value={language} onChange={(e) => setLanguage(e.target.value)} disabled={!!busy} className="rounded-r-full bg-transparent py-2 pr-3 pl-1 text-sm text-ink-2">
              <option value="">in their language</option>
              {LANGUAGES.map((l) => <option key={l} value={l}>in {l}</option>)}
            </select>
          </span>
        )}
        {isManager && <button onClick={edit} className={btn.quiet}><Pencil size={16} aria-hidden />Edit</button>}
      </div>
      {change && <p className="mb-6 rounded-xl bg-warn-tint px-4 py-3 text-ink"><b className="font-semibold">Something changed. </b>{change} <Link href="/decisions" className="font-semibold text-brand hover:underline">Compare them</Link></p>}

      <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <ProofPanel quote={item.source_quote} meeting={meeting} checks={item.enkrypt_checks} speakerMoment={typeof t === "number" ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}` : null} />
        <aside className="space-y-5 rounded-2xl bg-panel p-5">
          <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-y-3 text-ink">
            <dt className="text-sm text-soft">{isTask ? "Owner" : "Said by"}</dt><dd><Who name={item.owner} size={24} /></dd>
            {isTask && <><dt className="text-sm text-soft">Due</dt><dd>{item.deadline_iso || item.deadline_raw ? <><Due item={item} />{isLate(item) && <span className="block text-sm text-soft">{niceDate(item.deadline_iso!)}</span>}</> : "No date"}</dd>
            <dt className="text-sm text-soft">Status</dt><dd><StatusPill status={item.status} /></dd></>}
            <dt className="text-sm text-soft">Trust</dt><dd>{Math.round(item.trust_score * 100)}%</dd>
          </dl>
          {(needs.length > 0 || (item.dependency_hints?.length ?? 0) > 0) && <div className="border-t border-line pt-4"><h2 className="text-sm font-semibold text-ink">Waiting for</h2>{needs.length ? links(needs) : <p className="mt-1 text-sm text-soft">{item.dependency_hints!.join(", ")}</p>}</div>}
          {holds.length > 0 && <div className="border-t border-line pt-4"><h2 className="text-sm font-semibold text-ink">Holding up</h2>{links(holds)}</div>}
          {(older || item.supersedes_hint) && <div className="border-t border-line pt-4"><h2 className="text-sm font-semibold text-ink">Replaces</h2>{older ? links([older]) : <p className="mt-1 text-sm text-soft">{item.supersedes_hint}</p>}</div>}
          {isTask && <SendTask itemId={item.id} links={item.external_links ?? {}} canSend={isManager && item.review_state === "auto"} />}
        </aside>
      </div>

      {editing && (
        <Dialog title={isTask ? "Edit task" : "Edit decision"} onClose={() => setEditing(false)}>
          <form onSubmit={save} className="space-y-4 text-sm font-medium text-ink">
            <label className="block">{isTask ? "Task" : "Decision"}<textarea required rows={3} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} className={`${field} mt-1.5 font-normal`} /></label>
            <label className="block">Owner<input value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} className={`${field} mt-1.5 font-normal`} /></label>
            {isTask && <label className="block">Due<input value={form.deadline_raw} onChange={(e) => setForm({ ...form, deadline_raw: e.target.value })} placeholder="by Friday" className={`${field} mt-1.5 font-normal`} /></label>}
            {isTask && <label className="block">Status<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ItemStatus })} className={`${field} mt-1.5 font-normal`}>{KANBAN_COLUMNS.map((c) => <option key={c.status} value={c.status}>{c.label}</option>)}</select></label>}
            {problem && <Problem>{problem}</Problem>}
            <button disabled={!!busy} className={`${btn.primary} w-full`}>{busy === "save" ? "Saving..." : "Save"}</button>
          </form>
        </Dialog>
      )}
      {draft && (
        <Dialog title={`Ready for ${draft.to}`} onClose={() => setDraft(null)}>
          <p className="rounded-xl bg-panel p-4 whitespace-pre-line text-ink">{draft.text}</p>
          <p className="mt-3 text-sm text-soft">Nothing is sent until you approve it.</p>
          <div className="mt-5 flex gap-2"><Link href="/followups" className={btn.primary}>Go to follow-ups</Link><button onClick={() => setDraft(null)} className={btn.quiet}>Later</button></div>
        </Dialog>
      )}
      {toast && <Toast kind={toast.kind}>{toast.text}</Toast>}
    </Page>
  );
}
