"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";
import { useWorkspace } from "@/app/lib/project";
import { INTEGRATIONS } from "@/app/components/landing/content";
import { LOGOS } from "@/app/components/landing/logos";

type Saved = { id: string; tool: string; settings: { site?: string; label?: string; project?: string }; last_sync_at: string | null };
type FieldDef = { name: string; label: string; placeholder: string; help?: string; secret?: boolean };

const FORMS: Record<string, { fields: FieldDef[]; guide: string }> = {
  Jira: {
    guide: "jira",
    fields: [
      { name: "site", label: "Jira address", placeholder: "yourteam.atlassian.net" },
      { name: "email", label: "Your Jira email", placeholder: "you@company.com" },
      { name: "project", label: "Project key", placeholder: "FEST", help: "The letters before the number in FEST-12." },
      { name: "secret", label: "API token", placeholder: "Paste the token", secret: true },
    ],
  },
  Asana: {
    guide: "asana",
    fields: [
      { name: "project", label: "Project link", placeholder: "https://app.asana.com/..." },
      { name: "secret", label: "Personal access token", placeholder: "Paste the token", secret: true },
    ],
  },
  Linear: {
    guide: "linear",
    fields: [
      { name: "project", label: "Team code", placeholder: "ENG", help: "The letters before the number in ENG-12." },
      { name: "secret", label: "API key", placeholder: "Paste the key", secret: true },
    ],
  },
  Slack: { guide: "slack", fields: [{ name: "secret", label: "Webhook address", placeholder: "https://hooks.slack.com/services/...", secret: true }] },
  "Microsoft Teams": { guide: "teams", fields: [{ name: "secret", label: "Webhook address", placeholder: "Paste the address from Teams", secret: true }] },
};

const input = "mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500";

export default function IntegrationsPage() {
  const demo = useWorkspace()?.isDemo ?? false;
  const [saved, setSaved] = useState<Saved[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    apiFetch("/api/integrations")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setSaved(data.integrations);
      })
      .catch((e) => {
        setSaved([]);
        setLoadError(e instanceof Error && e.message ? e.message : "Could not load your tools.");
      });
  }, []);

  function start(tool: string) {
    setOpen(open === tool ? null : tool);
    setValues({});
    setError("");
  }

  async function connect(e: React.FormEvent, tool: string) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch("/api/integrations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...values, tool }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSaved((all) => [...(all ?? []).filter((i) => i.tool !== tool), data.integration]);
      setOpen(null);
      setValues({});
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect(i: Saved) {
    if (!confirm(`Disconnect ${i.tool}? Tasks already sent stay there.`)) return;
    const res = await apiFetch(`/api/integrations/${i.id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) setSaved((all) => (all ?? []).filter((x) => x.id !== i.id));
    else setLoadError("Could not disconnect it. Please try again.");
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-6">
      <Link href="/settings" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200"><ArrowLeft size={16} /> Settings</Link>
      <h1 className="mb-1 text-xl font-semibold text-white">Integrations</h1>
      <p className="mb-6 text-sm text-slate-400">Send checked tasks to your tracker, and get reminders and weekly reports in your team chat.</p>
      {demo && <p className="mb-4 rounded-lg bg-blue-950 px-4 py-3 text-sm text-blue-200">This is the shared demo, so connecting is turned off here. Create a free account to connect your own tools.</p>}
      {loadError && <p role="alert" className="mb-4 text-sm text-red-300">{loadError}</p>}

      <ul className="divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-slate-900">
        {INTEGRATIONS.map(({ name, does, color }) => {
          const on = saved?.find((i) => i.tool === name);
          const form = FORMS[name];
          return (
            <li key={name} className="p-4">
              <div className="flex flex-wrap items-center gap-4">
                <svg viewBox="0 0 24 24" width="24" height="24" fill={color} aria-hidden><path d={LOGOS[name]} /></svg>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-white">{name}</p>
                  <p className="text-sm text-slate-400">{on ? <span className="inline-flex items-center gap-1 text-emerald-300"><Check size={14} /> Connected{on.settings.label && on.settings.label !== "Channel connected" ? ` to ${on.settings.label}` : ""}</span> : does}</p>
                </div>
                {on ? (
                  <button onClick={() => disconnect(on)} className="rounded-lg px-3 py-1.5 text-sm text-red-300 hover:bg-red-950">Disconnect</button>
                ) : (
                  <button onClick={() => start(name)} disabled={demo || saved === null || !!loadError} aria-expanded={open === name} className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50">
                    {open === name ? "Cancel" : "Connect"}
                  </button>
                )}
              </div>
              {open === name && !on && (
                <form onSubmit={(e) => connect(e, name)} className="mt-4 grid gap-3 border-t border-slate-800 pt-4 sm:grid-cols-2">
                  {form.fields.map((f) => (
                    <label key={f.name} className="text-sm text-slate-300">
                      {f.label}
                      <input required type={f.secret ? "password" : "text"} autoComplete="off" value={values[f.name] ?? ""} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} placeholder={f.placeholder} className={input} />
                      {f.help && <span className="mt-1 block text-xs text-slate-400">{f.help}</span>}
                    </label>
                  ))}
                  <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                    <button disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50">{busy ? "Checking..." : `Connect ${name}`}</button>
                    <Link href={`/docs/integrations#${form.guide}`} target="_blank" className="text-sm text-blue-400 hover:underline">Where do I find these?</Link>
                  </div>
                  {error && <p role="alert" className="text-sm text-red-300 sm:col-span-2">{error}</p>}
                </form>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-slate-400">Keys are encrypted before they are stored and are never shown again.</p>
    </div>
  );
}
