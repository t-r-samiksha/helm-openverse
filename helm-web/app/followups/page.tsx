"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";
import { supabase } from "@/lib/supabase";
import { Avatar, btn, Due, Empty, Loading, niceDate, Page, Problem, Toast } from "../components/ui";
import { useManagerGuard } from "../lib/useRole";

type Followup = {
  id: string; item_id: string; tier: number; drafted_text: string; status: string; policy_passed: boolean; created_at: string;
  items: { text: string; owner: string | null; deadline_raw: string | null; deadline_iso: string | null; status: string; meetings: { title: string | null } | null } | null;
};
const TONE: Record<number, string> = { 1: "Friendly", 2: "Firm, with their manager copied", 3: "Urgent" };
const RESULT: Record<string, [string, string]> = { sent: ["Sent", "text-ok"], approved: ["Approved", "text-brand"], rejected: ["Not sent", "text-soft"], resolved: ["Task finished", "text-ok"] };

export default function FollowupsPage() {
  useManagerGuard();
  const [all, setAll] = useState<Followup[] | null>(null);
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState("");
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const say = (kind: "ok" | "err", text: string) => { setToast({ kind, text }); setTimeout(() => setToast(null), 5000); };

  async function load() {
    const [f, u] = await Promise.all([
      supabase.from("escalation_logs").select("*, items(text, owner, deadline_raw, deadline_iso, status, meetings(title))").order("created_at", { ascending: false }),
      supabase.from("users").select("name, email"),
    ]);
    setError(!!f.error);
    setAll((f.data as Followup[]) ?? []);
    setEmails(Object.fromEntries((u.data ?? []).filter((x) => x.name && x.email).map((x) => [String(x.name).toLowerCase(), x.email as string])));
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  async function decide(f: Followup, action: "approve" | "reject") {
    setBusy(f.id);
    try {
      const res = await apiFetch("/api/followup/resolve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ escalation_id: f.id, action }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error);
      if (action === "reject") say("ok", "Not sent.");
      else if (d.email_sent) say("ok", `Sent to ${d.sent_to}.`);
      else if (d.sent_to?.endsWith(".example")) say("ok", "Approved. In the demo, no email is sent.");
      else if (d.sent_to) say("err", `Approved, but the email to ${d.sent_to} did not go out.`);
      else say("ok", "Approved. There is no email address on file, so nothing was sent.");
      await load();
    } catch (e) {
      say("err", e instanceof Error && e.message ? e.message : "That did not work. Please try again.");
    } finally {
      setBusy("");
    }
  }

  const pending = (all ?? []).filter((f) => f.status === "pending");
  const past = (all ?? []).filter((f) => f.status !== "pending");

  return (
    <Page title="Follow-ups" intro="Helm writes these when a task is late or stuck. Nothing goes out until you say so.">
      {error ? <Problem retry={load}>Could not load the follow-ups.</Problem> : all === null ? <Loading /> : (
        <>
          {pending.length === 0 && <Empty title="Nothing to approve" action={<Link href="/items" className={btn.second}>Go to tasks</Link>}>Open a late task and choose Write a follow-up, and it will wait for you here.</Empty>}
          <ul className="space-y-5">
            {pending.map((f) => {
              const owner = f.items?.owner ?? null;
              const email = owner ? emails[owner.toLowerCase()] : undefined;
              return (
                <li key={f.id} className="overflow-hidden rounded-2xl border border-line">
                  <div className="flex flex-wrap items-start gap-3 bg-panel px-5 py-4">
                    <Avatar name={owner} size={38} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-ink">To {owner ?? "nobody yet"}{email && <span className="ml-2 text-sm font-normal text-soft">{email}</span>}</p>
                      <p className="text-sm text-soft">About <Link href={`/items/${f.item_id}`} className="font-medium text-ink hover:underline">{f.items?.text ?? "a task"}</Link></p>
                    </div>
                    {f.items && <p className="text-sm"><Due item={f.items} /></p>}
                  </div>
                  <div className="px-5 py-5">
                    <p className="max-w-[62ch] text-lg leading-relaxed whitespace-pre-line text-ink">{f.drafted_text}</p>
                    <p className={`mt-4 flex items-center gap-2 text-sm ${f.policy_passed ? "text-soft" : "text-bad"}`}>
                      {f.policy_passed ? <ShieldCheck size={16} className="text-ok" aria-hidden /> : <ShieldAlert size={16} aria-hidden />}
                      {TONE[f.tier] ?? TONE[1]}. {f.policy_passed ? "Checked: polite, and nothing private in it." : "This message did not pass the check."}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center gap-2">
                      <button onClick={() => decide(f, "approve")} disabled={!!busy} className={btn.primary}>{busy === f.id ? "One moment..." : email ? "Approve and send" : "Approve"}</button>
                      <button onClick={() => decide(f, "reject")} disabled={!!busy} className={btn.quiet}>Don&apos;t send</button>
                      {!email && <span className="text-sm text-soft">No email address for {owner ?? "this person"}, so it will only be recorded.</span>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {past.length > 0 && (
            <section className="mt-10">
              <h2 className="text-lg font-semibold text-ink">Earlier</h2>
              <ul className="mt-1 divide-y divide-line">
                {past.map((f) => (
                  <li key={f.id} className="flex items-start gap-3 py-3.5">
                    <Avatar name={f.items?.owner ?? null} />
                    <p className="min-w-0 flex-1"><span className="line-clamp-1 text-ink">{f.drafted_text || f.items?.text}</span><span className="text-sm text-soft">{niceDate(f.created_at)}</span></p>
                    <span className={`text-sm font-semibold ${RESULT[f.status]?.[1] ?? "text-soft"}`}>{RESULT[f.status]?.[0] ?? f.status}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {toast && <Toast kind={toast.kind}>{toast.text}</Toast>}
    </Page>
  );
}
