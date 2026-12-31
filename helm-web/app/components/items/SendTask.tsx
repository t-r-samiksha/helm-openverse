"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";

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
    <div className="mb-5">
      <p className="mb-2 text-sm font-medium text-slate-300">In your other tools</p>
      <div className="flex flex-wrap items-center gap-2">
        {names.map((t) => (
          <a key={t} href={sent[t].url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-sm text-blue-300 hover:bg-slate-700">
            {t === "Asana" ? "Asana" : `${t} ${sent[t].key}`} <ExternalLink size={14} />
          </a>
        ))}
        {tools?.filter((t) => !sent[t]).map((t) => (
          <button key={t} onClick={() => send(t)} disabled={!!busy} className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-50">{busy === t ? "Sending..." : `Send to ${t}`}</button>
        ))}
        {tools?.length === 0 && !names.length && <Link href="/settings/integrations" className="text-sm text-blue-400 hover:underline">Connect Jira, Asana or Linear</Link>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
    </div>
  );
}
