"use client";

import { useState } from "react";
import { Avatar } from "../ui";

/** Who is in this channel. */
export default function ChannelMembersButton({ members }: { members: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={`${members.length} members`} className="flex items-center rounded-full py-1 pr-3 pl-2.5 text-sm text-soft hover:bg-fill">
        <span className="mr-2 flex">{members.slice(0, 3).map((m, i) => <span key={i} className="-ml-1.5 rounded-full ring-2 ring-page"><Avatar name={m} size={24} /></span>)}</span>
        {members.length}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <ul className="absolute top-full right-0 z-20 mt-1 max-h-72 w-60 overflow-y-auto rounded-2xl border border-line bg-page p-2 shadow-xl">
            {members.map((name, i) => <li key={i} className="flex items-center gap-2.5 px-2 py-1.5 text-ink"><Avatar name={name} /><span className="truncate">{name}</span></li>)}
          </ul>
        </>
      )}
    </div>
  );
}
