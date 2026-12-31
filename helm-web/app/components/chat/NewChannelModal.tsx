"use client";

import { useState } from "react";
import { Avatar, btn, Dialog, field } from "../ui";

type DirectoryUser = { id: string; name: string; email?: string };

export default function NewChannelModal({
  directory,
  onClose,
  onCreate,
}: {
  directory: DirectoryUser[];
  onClose: () => void;
  onCreate: (name: string, memberIds: string[]) => void;
}) {
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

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

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function submit() {
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreate(trimmed, Array.from(selected));
  }

  return (
    <Dialog title="New channel" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="block text-sm font-medium text-ink">Name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="sponsors" className={`${field} mt-1.5`} /></label>
        <p className="mt-5 text-sm font-medium text-ink">Who is in it?</p>
        <p className="text-sm text-soft">{selected.size === 0 ? "Pick nobody and everyone in the workspace can see it." : `Only you and the ${selected.size} you picked can see it.`}</p>
        {directory.length > 6 && <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a teammate" aria-label="Find a teammate" className={`${field} mt-3`} />}
        <div className="mt-2 max-h-56 overflow-y-auto">
          {filtered.length === 0 && <p className="py-2 text-sm text-soft">{directory.length ? "Nobody by that name." : "Nobody else is here yet."}</p>}
          {filtered.map((u) => (
            <label key={u.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-ink hover:bg-fill">
              <input type="checkbox" checked={selected.has(u.id)} onChange={() => toggle(u.id)} className="size-4.5 accent-brand" /><Avatar name={u.name} /><span className="truncate">{u.name}</span>
            </label>
          ))}
        </div>
        <button disabled={!name.trim()} className={`${btn.primary} mt-5 w-full`}>Create the channel</button>
      </form>
    </Dialog>
  );
}
