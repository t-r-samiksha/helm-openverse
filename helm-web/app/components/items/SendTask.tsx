"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";
import { INTEGRATIONS } from "../landing/content";
import { LOGOS } from "../landing/logos";

type Links = Record<string, { key: string; url: string }>;
const TRACKERS = ["Jira", "Asana", "Linear"];

/** Links to a task's copies in other tools and, for leads, buttons to send it. */
export default function SendTask({ itemId, links, canSend }: { itemId: string; links: Links; canSend: boolean }) {
  const [sent, setSent] = useState<Links>(links);
  const [tools, setTools] = useState<string[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!canSend) return;
    apiFetch("/api/integrations").then((r) => (r.ok ? r.json() : { integrations: [] }))
      .then((d) => setTools(d.integrations.map((i: { tool: string }) => i.tool).filter((t: string) => TRACKERS.includes(t))))
      .catch(() => setTools([]));
  }, [canSend]);

  async function send(tool: string) {
    setBusy(tool);
    setError("");
    try {
      const res = await apiFetch(`/api/send/${itemId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tool }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSent((s) => ({ ...s, [tool]: data.sent }));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Could not send this task. Please try again.");
    } finally {
      setBusy("");
    }
  }

  const names = Object.keys(sent);
  if (!names.length && !canSend) return null;
  return (
    <div className="border-t border-line pt-4">
      <h2 className="text-sm font-semibold text-ink">In your other tools</h2>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {names.map((t) => (
          <a key={t} href={sent[t].url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-page px-3 py-2 text-sm font-semibold text-ink hover:ring-2 hover:ring-brand">
            <Logo tool={t} />{t === "Asana" ? "Open in Asana" : sent[t].key}<ExternalLink size={14} className="text-soft" aria-hidden />
          </a>
        ))}
        {tools?.filter((t) => !sent[t]).map((t) => (
          <button key={t} onClick={() => send(t)} disabled={!!busy} className="inline-flex items-center gap-2 rounded-lg bg-page px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line-2 hover:ring-2 hover:ring-brand disabled:opacity-50"><Logo tool={t} />{busy === t ? "Sending..." : `Send to ${t}`}</button>
        ))}
        {tools?.length === 0 && !names.length && <Link href="/settings/integrations" className="text-sm font-medium text-brand hover:underline">Connect Jira, Asana or Linear</Link>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
    </div>
  );
}

function Logo({ tool }: { tool: string }) {
  return <svg viewBox="0 0 24 24" width="16" height="16" fill={INTEGRATIONS.find((i) => i.name === tool)?.color} aria-hidden><path d={LOGOS[tool]} /></svg>;
}
