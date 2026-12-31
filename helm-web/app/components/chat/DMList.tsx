"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Avatar, field } from "../ui";
import type { Channel } from "./types";
import UnreadBadge from "./UnreadBadge";

type DirectoryUser = { id: string; name: string; email?: string };

/** Direct-message conversations for the current user. */
export default function DMList({
  dms,
  selectedId,
  onSelect,
  directory,
  onCreateDM,
}: {
  dms: Channel[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  directory: DirectoryUser[];
  onCreateDM: (userId: string, userName: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = directory.filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const username = u.email?.split("@")[0] ?? "";
    return (
      u.name.toLowerCase().includes(q) ||
      username.toLowerCase().includes(q) ||
      (u.email ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div className="mb-1 flex items-center justify-between pr-1 pl-3">
        <h2 className="text-sm text-soft">People</h2>
        <button onClick={() => { setOpen((v) => !v); setQuery(""); }} aria-expanded={open} aria-label="Message someone" className="rounded-full p-1.5 text-soft hover:bg-fill hover:text-ink"><Plus size={17} /></button>
      </div>
      {open && (
        <div className="mb-2 overflow-hidden rounded-xl bg-page p-2 shadow-sm">
          <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a teammate" aria-label="Find a teammate" className={field} />
          <div className="mt-1 max-h-56 overflow-y-auto">
            {filtered.length === 0 && <p className="px-2 py-2 text-sm text-soft">{directory.length ? "Nobody by that name." : "Nobody else is here yet."}</p>}
            {filtered.map((u) => (
              <button key={u.id} onClick={() => { onCreateDM(u.id, u.name); setOpen(false); setQuery(""); }} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-ink hover:bg-fill">
                <Avatar name={u.name} /><span className="truncate">{u.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-0.5">
        {dms.map((c) => (
          <button key={c.id} onClick={() => onSelect(c.id)} className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${c.id === selectedId ? "bg-page font-semibold text-ink shadow-sm" : "text-ink-2 hover:bg-fill"}`}>
            <Avatar name={c.name} size={22} /><span className="flex-1 truncate">{c.name}</span><UnreadBadge count={c.unread} />
          </button>
        ))}
      </div>
    </div>
  );
}
