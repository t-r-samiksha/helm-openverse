"use client";
import { apiFetch } from "@/app/lib/apiFetch";

import { useManagerGuard } from "../lib/useRole";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { ItemChecks } from "../components/types";
import { btn, Empty, field, Loading, Page, Problem, Said, Toast, Who } from "../components/ui";

type ReviewState = "pending_review" | "quarantined";

type Item = {
  id: string;
  type: "decision" | "action_item";
  text: string;
  owner: string | null;
  deadline_raw: string | null;
  status: string;
  trust_score: number;
  review_state: ReviewState;
  review_reason?: string | null;
  source_quote: string | null;
  meeting_id: string;
  enkrypt_checks?: ItemChecks | null;
};

type DirUser = { id: string; name: string; email: string | null };

export default function ReviewPage() {
  useManagerGuard();
  const [items, setItems]       = useState<Item[]>([]);
  const [meetingTitles, setMeetingTitles] = useState<Map<string, string>>(new Map());
  const [usersByName, setUsersByName] = useState<Map<string, DirUser[]>>(new Map());
  const [loading, setLoading]   = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [actioning, setActioning] = useState<string | null>(null);
  const [toast, setToast]       = useState<{ msg: string; ok: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const [itemsRes, meetingsRes, usersRes] = await Promise.all([
        supabase
          .from("items")
          .select("*")
          .in("review_state", ["pending_review", "quarantined"])
          .order("created_at", { ascending: false }),
        supabase.from("meetings").select("id, title"),
        supabase.from("users").select("id, name, email"),
      ]);
      if (itemsRes.error) throw new Error(itemsRes.error.message);
      setItems(itemsRes.data ?? []);
      const m = new Map<string, string>();
      (meetingsRes.data ?? []).forEach((r: { id: string; title: string }) =>
        m.set(r.id, r.title)
      );
      setMeetingTitles(m);
      // Directory keyed by lowercased name, to spot two people with the same name.
      const u = new Map<string, DirUser[]>();
      (usersRes.data ?? []).forEach((r: DirUser) => {
        const k = String(r.name || "").trim().toLowerCase();
        if (!k) return;
        if (!u.has(k)) u.set(k, []);
        u.get(k)!.push(r);
      });
      setUsersByName(u);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load this page.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  function showToast(msg: string, ok: boolean) {
    setToast({ msg, ok });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }

  async function act(itemId: string, action: "accept" | "edit" | "fix" | "discard", text?: string) {
    setActioning(itemId);
    try {
      const res = await apiFetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_id: itemId, action, text }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? "That did not work. Please try again.", false);
        return;
      }
      setItems((prev) => prev.filter((i) => i.id !== itemId));
      setEditingId(null);
      const labels = { accept: "Kept, and added to the board.", edit: "Saved, and added to the board.", fix: "Corrected, and added to the board.", discard: "Thrown away." };
      showToast(labels[action], true);
    } catch {
      showToast("Could not reach Helm. Please try again.", false);
    } finally {
      setActioning(null);
    }
  }

  // An item is an owner conflict when its owner name maps to more than one user
  // in the directory (or the pipeline flagged it via review_reason). Works even
  // if the review_reason column hasn't been added yet.
  function conflictUsers(item: Item): DirUser[] {
    if (!item.owner) return [];
    const matches = usersByName.get(item.owner.trim().toLowerCase()) ?? [];
    const flagged = item.review_reason?.includes("Multiple users") ?? false;
    return matches.length > 1 || (flagged && matches.length > 0) ? matches : [];
  }

  async function assignOwner(item: Item, user: DirUser) {
    setActioning(item.id);
    try {
      const res = await apiFetch(`/api/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner: user.name,
          owner_id: user.id,
          review_state: "auto",
          review_reason: null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? "That did not work. Please try again.", false);
        return;
      }
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      showToast(`Given to ${user.name}.`, true);
    } catch {
      showToast("Could not reach Helm. Please try again.", false);
    } finally {
      setActioning(null);
    }
  }

  const quarantined   = items.filter((i) => i.review_state === "quarantined");
  const pendingReview = items.filter((i) => i.review_state === "pending_review");
  const busy = (id: string) => actioning === id;

  const card = (item: Item) => {
    const people = conflictUsers(item);
    const shared = { item, meetingTitle: meetingTitles.get(item.meeting_id), busy: busy(item.id), onDiscard: () => act(item.id, "discard") };
    if (item.review_state === "pending_review" && people.length > 0)
      return <OwnerCard key={item.id} {...shared} candidates={people} onAssign={(u) => assignOwner(item, u)} />;
    return (
      <ReviewCard key={item.id} {...shared} editing={editingId === item.id} editText={editText}
        onEdit={() => { setEditingId(item.id); setEditText(item.text); }} onEditChange={setEditText} onEditCancel={() => setEditingId(null)}
        onAccept={() => act(item.id, "accept")} onSaveEdit={() => act(item.id, "edit", editText)} onFix={() => act(item.id, "fix")} />
    );
  };

  return (
    <Page title="To check" intro="Helm could not fully prove these from what was said. You decide what goes on the board.">
      {loadError ? <Problem retry={load}>{loadError}</Problem> : loading ? <Loading /> : (
        <>
          {items.length === 0 && (
            <Empty title="Nothing to check" action={<Link href="/challenge" className={btn.second}>Try to fool Helm</Link>}>
              Every task Helm wrote matches what was said. Want to see it catch a mistake?
            </Empty>
          )}
          {pendingReview.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold text-ink">Not sure about {pendingReview.length === 1 ? "this one" : `these ${pendingReview.length}`}</h2>
              <ul className="mt-4 space-y-4">{pendingReview.map(card)}</ul>
            </section>
          )}
          {quarantined.length > 0 && (
            <section className={pendingReview.length ? "mt-10" : ""}>
              <h2 className="text-lg font-semibold text-ink">Probably never said</h2>
              <p className="text-soft">The meeting does not back these up. They stay hidden from everyone until you decide.</p>
              <ul className="mt-4 space-y-4">{quarantined.map(card)}</ul>
            </section>
          )}
        </>
      )}
      {toast && <Toast kind={toast.ok ? "ok" : "err"}>{toast.msg}</Toast>}
    </Page>
  );
}

function Shell({ item, meetingTitle, busy, children }: { item: Item; meetingTitle?: string; busy: boolean; children: React.ReactNode }) {
  return (
    <li className={`rounded-2xl border p-5 md:p-6 ${item.review_state === "quarantined" ? "border-bad-line" : "border-line"} ${busy ? "pointer-events-none opacity-50" : ""}`}>
      <p className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-soft">
        <span>{item.type === "decision" ? "Decision" : "Task"}</span>
        {item.owner && <Who name={item.owner} />}
        {item.deadline_raw && <span>{item.deadline_raw}</span>}
        {meetingTitle && <Link href={`/meetings/${item.meeting_id}`} className="hover:text-ink hover:underline">{meetingTitle}</Link>}
      </p>
      {children}
    </li>
  );
}

/** What Helm wrote, what was really said, and what to do about it. */
function ReviewCard({ item, meetingTitle, editing, editText, busy, onEdit, onEditChange, onEditCancel, onAccept, onSaveEdit, onDiscard, onFix }: {
  item: Item; meetingTitle?: string; editing: boolean; editText: string; busy: boolean;
  onEdit: () => void; onEditChange: (t: string) => void; onEditCancel: () => void;
  onAccept: () => void; onSaveEdit: () => void; onDiscard: () => void; onFix: () => void;
}) {
  const second = item.enkrypt_checks?.verifier;
  // Without the right owner's name the server can't apply an owner fix.
  const fix = second?.verdict === "wrong_owner" && !second.owner ? null : second?.fix;
  const why = second?.why ?? item.review_reason;

  return (
    <Shell item={item} meetingTitle={meetingTitle} busy={busy}>
      {editing ? (
        <textarea aria-label="Correct the wording" value={editText} onChange={(e) => onEditChange(e.target.value)} rows={3} autoFocus className={`${field} text-base`} />
      ) : (
        <p className="max-w-[62ch] text-lg leading-snug font-semibold text-ink">{item.text}</p>
      )}
      {why && <p className="mt-2 max-w-[68ch] text-ink-2">{why}</p>}
      {item.source_quote && (
        <p className="mt-4"><span className="block text-sm text-soft">What was said</span><Said>{item.source_quote}</Said></p>
      )}
      {fix && !editing && (
        <div className="mt-4 rounded-xl bg-brand-tint px-4 py-3">
          <p className="text-sm text-soft">Helm suggests</p>
          <p className="font-medium text-ink">{fix}</p>
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {editing ? (
          <>
            <button onClick={onSaveEdit} disabled={!editText.trim()} className={btn.primary}>Save and keep</button>
            <button onClick={onEditCancel} className={btn.quiet}>Cancel</button>
          </>
        ) : (
          <>
            {fix && <button onClick={onFix} className={btn.primary}>Use the suggestion</button>}
            <button onClick={onAccept} className={fix ? btn.second : btn.primary}>{fix ? "Keep as written" : "Keep it"}</button>
            <button onClick={onEdit} className={btn.second}>Edit</button>
            <button onClick={onDiscard} className={btn.danger}>Throw away</button>
          </>
        )}
      </div>
    </Shell>
  );
}

/** Two people share a name, so someone who knows them picks the right one. */
function OwnerCard({ item, candidates, meetingTitle, busy, onAssign, onDiscard }: {
  item: Item; candidates: DirUser[]; meetingTitle?: string; busy: boolean; onAssign: (user: DirUser) => void; onDiscard: () => void;
}) {
  return (
    <Shell item={item} meetingTitle={meetingTitle} busy={busy}>
      <p className="max-w-[62ch] text-lg leading-snug font-semibold text-ink">{item.text}</p>
      {item.source_quote && <p className="mt-3"><Said>{item.source_quote}</Said></p>}
      <p className="mt-4 text-ink-2">{candidates.length === 1 ? `Is this the right ${item.owner}?` : `Which ${item.owner} is this for?`}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {candidates.map((u) => <button key={u.id} onClick={() => onAssign(u)} className={btn.second}><Who name={u.name} />{u.email && <span className="font-normal text-soft">{u.email}</span>}</button>)}
        <button onClick={onDiscard} className={btn.danger}>Throw away</button>
      </div>
    </Shell>
  );
}
