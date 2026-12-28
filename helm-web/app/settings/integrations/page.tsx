"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";
import IntegrationHealthRow, { type Integration } from "../../components/settings/IntegrationHealthRow";
import { WORKSPACE_ID } from "../../lib/project";

const TOOLS = ["Jira", "Asana", "Linear", "Trello"];
const field = "mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500";

export default function IntegrationsPage() {
  const [saved, setSaved] = useState<Integration[] | null>(null);
  const [tool, setTool] = useState(TOOLS[0]);
  const [project, setProject] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch(`/api/integrations?workspace_id=${WORKSPACE_ID}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setSaved(data.integrations ?? []);
      })
      .catch((e) => {
        setSaved([]);
        setError(e instanceof Error && e.message ? e.message : "Could not load your tools.");
      });
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspace_id: WORKSPACE_ID, tool, project_key: project.trim(), type_map: { decision: "Task", action_item: "Task" } }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSaved((all) => [data.integration, ...(all ?? [])]);
      setProject("");
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not save this tool.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Remove this tool's settings?")) return;
    const res = await apiFetch(`/api/integrations/${id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) setSaved((all) => (all ?? []).filter((i) => i.id !== id));
    else setError("Could not remove it. Please try again.");
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-6">
      <Link href="/settings" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200">
        <ArrowLeft size={16} /> Settings
      </Link>
      <h1 className="mb-1 text-xl font-semibold text-white">Integrations</h1>
      <p className="mb-6 text-sm text-slate-400">
        Choose how Helm&apos;s tasks should look in your team&apos;s tracker, and preview one. Helm does not send tasks to these tools yet.
      </p>

      <form onSubmit={add} className="mb-6 grid items-end gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-[1fr_1fr_auto]">
        <label className="text-sm text-slate-300">
          Tool
          <select value={tool} onChange={(e) => setTool(e.target.value)} className={field}>
            {TOOLS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="text-sm text-slate-300">
          Project name or key
          <input value={project} onChange={(e) => setProject(e.target.value)} maxLength={60} placeholder="FEST" className={field} />
        </label>
        <button disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50">
          {busy ? "Saving..." : "Add tool"}
        </button>
      </form>
      {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}

      {saved === null && <div className="h-24 animate-pulse rounded-2xl bg-slate-900" />}
      {saved?.length === 0 && !error && <p className="text-sm text-slate-400">No tools added yet.</p>}
      <div className="space-y-4">
        {saved?.map((i) => <IntegrationHealthRow key={i.id} integration={i} onRemove={remove} />)}
      </div>
    </div>
  );
}
