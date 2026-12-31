"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, Search } from "lucide-react";
import { signOut, useWorkspace } from "../lib/project";
import { useRole } from "../lib/useRole";
import NotificationBell from "./NotificationBell";
import { Avatar } from "./ui";

/** Ask box, alerts and your account. "/" jumps to the ask box. */
export default function Topbar({ onMenu }: { onMenu: () => void }) {
  const router = useRouter();
  const workspace = useWorkspace();
  const { name, email, isManager } = useRole();
  const [question, setQuestion] = useState("");
  const [open, setOpen] = useState(false);
  const ask = useRef<HTMLInputElement>(null);
  const account = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key !== "/" || (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      ask.current?.focus();
    };
    const away = (e: MouseEvent) => !account.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", key);
    document.addEventListener("mousedown", away);
    return () => { window.removeEventListener("keydown", key); document.removeEventListener("mousedown", away); };
  }, []);

  async function leave(to: string) {
    await signOut();
    router.push(to);
  }

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line bg-page px-4 md:px-10">
      <button onClick={onMenu} className="-ml-1 rounded-lg p-2 text-ink hover:bg-fill md:hidden" aria-label="Open menu"><Menu size={22} /></button>
      <form role="search" className="relative min-w-0 max-w-xl flex-1" onSubmit={(e) => {
        e.preventDefault();
        if (!question.trim()) return;
        router.push(`/search?q=${encodeURIComponent(question.trim())}`);
        setQuestion("");
        ask.current?.blur();
      }}>
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-soft" aria-hidden />
        <input ref={ask} value={question} onChange={(e) => setQuestion(e.target.value)} aria-label="Ask about your meetings" placeholder="Ask about any meeting"
          className="w-full rounded-full border border-transparent bg-panel py-2 pr-4 pl-10 text-sm text-ink placeholder:text-soft hover:border-line-2 focus:border-brand focus:bg-page focus:outline-none focus:ring-2 focus:ring-brand" />
      </form>
      <div className="ml-auto flex items-center gap-2">
        {workspace?.isDemo && (
          <button onClick={() => leave("/signup")} className="rounded-full bg-brand-tint px-3.5 py-1.5 text-sm font-semibold text-brand hover:bg-brand-line">
            Demo<span className="hidden lg:inline">: create your own workspace</span>
          </button>
        )}
        <NotificationBell />
        <div className="relative" ref={account}>
          <button onClick={() => setOpen(!open)} aria-label="Your account" aria-expanded={open} className="flex rounded-full"><Avatar name={name || email || null} size={34} /></button>
          {open && (
            <div className="absolute right-0 z-50 mt-2 w-60 rounded-xl border border-line bg-page p-1.5 shadow-xl">
              <div className="px-3 py-2">
                <p className="truncate font-semibold text-ink">{name || "Your account"}</p>
                <p className="truncate text-sm text-soft">{email}</p>
                <p className="text-sm text-soft">{isManager ? "Team lead" : "Member"}</p>
              </div>
              <Link href="/docs" target="_blank" className="block rounded-lg px-3 py-2 text-sm text-ink hover:bg-panel">Help and guides</Link>
              <button onClick={() => leave("/login")} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-panel">Sign out</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
