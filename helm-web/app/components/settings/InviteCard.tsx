"use client";

import { useState } from "react";
import { useWorkspace } from "@/app/lib/project";

/** The link teammates use to join this workspace. */
export default function InviteCard() {
  const ws = useWorkspace();
  const [copied, setCopied] = useState(false);
  if (!ws?.inviteCode || ws.isDemo) return null;
  const link = `${window.location.origin}/signup?code=${ws.inviteCode}`;
  return (
    <div className="mb-4 rounded-lg bg-slate-950 p-4">
      <label className="text-sm text-slate-300">
        Invite people with this link
        <span className="mt-2 flex gap-2">
          <input readOnly value={link} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <button type="button" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500">{copied ? "Copied" : "Copy link"}</button>
        </span>
      </label>
      <p className="mt-2 text-sm text-slate-400">Anyone with the link can join {ws.name} as a member. Share it only with your team.</p>
    </div>
  );
}
