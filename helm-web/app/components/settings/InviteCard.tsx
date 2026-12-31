"use client";

import { useState } from "react";
import { useWorkspace } from "@/app/lib/project";
import { btn, field } from "../ui";

/** The link teammates use to join this workspace. */
export default function InviteCard() {
  const ws = useWorkspace();
  const [copied, setCopied] = useState(false);
  if (!ws?.inviteCode || ws.isDemo) return null;
  const link = `${window.location.origin}/signup?code=${ws.inviteCode}`;
  return (
    <div className="mb-5 rounded-2xl bg-brand-tint p-5">
      <label className="text-sm font-medium text-ink">
        Invite people with this link
        <span className="mt-2 flex gap-2">
          <input readOnly value={link} onFocus={(e) => e.target.select()} className={`${field} min-w-0 flex-1`} />
          <button type="button" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))} className={btn.primary}>{copied ? "Copied" : "Copy link"}</button>
        </span>
      </label>
      <p className="mt-2 text-sm text-soft">Anyone with the link can join {ws.name} as a member. Share it only with your team.</p>
    </div>
  );
}
