"use client";

import { useState } from "react";
import { apiFetch } from "@/app/lib/apiFetch";

export type Integration = { id: string; tool: string; project_key: string | null; type_map: Record<string, string> | null };

const HELM_TYPES: [string, string][] = [["decision", "Decision"], ["action_item", "Task"]];
const TOOL_TYPES = ["Task", "Story", "Bug", "Epic"];

/** One saved tool: how Helm's items are named in it, and a preview. */
export default function IntegrationHealthRow({ integration, onRemove }: { integration: Integration; onRemove: (id: string) => void }) {
  const [map, setMap] = useState<Record<string, string>>(integration.type_map ?? {});
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<Record<string, string> | null>(null);
  const url = `/api/integrations/${integration.id}`;

  async function choose(type: string, value: string) {
    const [before, next] = [map, { ...map, [type]: value }];
    setMap(next);
    setPreview(null);
    const res = await apiFetch(`${url}/mapping`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type_map: next }),
    }).catch(() => null);
    if (!res?.ok) setMap(before);
    setNote(res?.ok ? "Saved." : "Could not save. Please try again.");
  }

  async function showPreview() {
    const res = await apiFetch(`${url}/test`, { method: "POST" }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setPreview(res?.ok ? data.sample_output : null);
    setNote(res?.ok ? "" : data?.error ?? "Could not make a preview.");
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium text-white">{integration.tool}</p>
          <p className="text-xs text-slate-400">{integration.project_key ? `Project ${integration.project_key}` : "No project set"}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={showPreview} className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700">Preview a task</button>
          <button onClick={() => onRemove(integration.id)} className="rounded-lg bg-red-950 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-900">Remove</button>
        </div>
      </div>
      <div className="mt-4 space-y-2 border-t border-slate-800 pt-3">
        {HELM_TYPES.map(([type, label]) => (
          <label key={type} className="flex items-center gap-2 text-sm text-slate-300">
            <span className="w-40">{label} in Helm becomes</span>
            <select
              value={map[type] ?? "Task"}
              onChange={(e) => choose(type, e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {TOOL_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        ))}
      </div>
      <p role="status" className="mt-2 min-h-4 text-xs text-slate-400">{note}</p>
      {preview && (
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg bg-slate-950 p-3 text-xs">
          {Object.entries(preview).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-slate-400">{k}</dt>
              <dd className="break-words text-slate-200">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
