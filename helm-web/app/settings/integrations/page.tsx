"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { btn, field, Page, Problem } from "@/app/components/ui";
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
    <Page title="Connected tools" back={{ href: "/settings", label: "Settings" }} intro="Send checked tasks to your tracker, and get reminders and weekly reports in your team chat.">
      {demo && <p className="mb-5 rounded-xl bg-brand-tint px-4 py-3 text-sm text-ink">This is the shared demo, so connecting is turned off here. Create a free account to connect your own tools.</p>}
      {loadError && <div className="mb-5"><Problem>{loadError}</Problem></div>}

      <ul className="divide-y divide-line border-y border-line">
        {INTEGRATIONS.map(({ name, does, color }) => {
          const on = saved?.find((i) => i.tool === name);
          const form = FORMS[name];
          return (
            <li key={name} className="py-5">
              <div className="flex flex-wrap items-center gap-4">
                <svg viewBox="0 0 24 24" width="28" height="28" fill={color} aria-hidden><path d={LOGOS[name]} /></svg>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-semibold text-ink">{name}</p>
                  <p className="text-soft">{on ? <span className="inline-flex items-center gap-1 text-ok"><Check size={14} /> Connected{on.settings.label && on.settings.label !== "Channel connected" ? ` to ${on.settings.label}` : ""}</span> : does}</p>
                </div>
                {on ? (
                  <button onClick={() => disconnect(on)} className={btn.danger}>Disconnect</button>
                ) : (
                  <button onClick={() => start(name)} disabled={demo || saved === null || !!loadError} aria-expanded={open === name} className={btn.second}>
                    {open === name ? "Cancel" : "Connect"}
                  </button>
                )}
              </div>
              {open === name && !on && (
                <form onSubmit={(e) => connect(e, name)} className="mt-5 grid gap-4 rounded-2xl bg-panel p-5 sm:grid-cols-2">
                  {form.fields.map((f) => (
                    <label key={f.name} className="text-sm font-medium text-ink">
                      {f.label}
                      <input required type={f.secret ? "password" : "text"} autoComplete="off" value={values[f.name] ?? ""} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} placeholder={f.placeholder} className={`${field} mt-1.5`} />
                      {f.help && <span className="mt-1 block font-normal text-soft">{f.help}</span>}
                    </label>
                  ))}
                  <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                    <button disabled={busy} className={btn.primary}>{busy ? "Checking..." : `Connect ${name}`}</button>
                    <Link href={`/docs/integrations#${form.guide}`} target="_blank" className="text-sm font-semibold text-brand hover:underline">Where do I find these?</Link>
                  </div>
                  {error && <p role="alert" className="text-sm text-bad sm:col-span-2">{error}</p>}
                </form>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-soft">Keys are encrypted before they are stored and are never shown again.</p>
    </Page>
  );
}
