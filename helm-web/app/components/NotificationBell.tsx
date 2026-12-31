"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useRole } from "@/app/lib/useRole";

type Notice = { id: string; text: string; href: string };

/** Things waiting for a decision. */
export default function NotificationBell() {
  const { isManager } = useRole();
  const [open, setOpen] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isManager) return;
    let active = true;
    async function load() {
      try {
        const { data } = await supabase
          .from("items")
          .select("id, text, review_state")
          .in("review_state", ["pending_review", "quarantined"]);
        if (!active || !data) return;
        setNotices(
          data.map((i) => ({
            id: i.id,
            text: i.text,
            href: "/review",
          }))
        );
      } catch {
        /* ignore */
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [isManager]);

  // Close on outside click.
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  if (!isManager) return null;
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-full p-2 text-soft hover:bg-fill hover:text-ink"
        aria-label="Notifications"
      >
        <Bell size={20} aria-hidden />
        {notices.length > 0 && (
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-bad" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-line bg-page shadow-xl">
          {notices.length > 0 && <p className="border-b border-line px-5 py-3 text-sm font-semibold text-ink">Waiting for you to check</p>}
          {notices.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-soft">
              Nothing needs you right now.
            </p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {notices.slice(0, 8).map((n) => (
                <li key={n.id}>
                  <Link
                    href={n.href}
                    onClick={() => setOpen(false)}
                    className="block border-b border-line px-5 py-3 text-sm text-ink last:border-0 hover:bg-fill"
                  >
                    {n.text}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
