"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus, ShipWheel } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useWorkspace } from "../lib/project";
import { useRole } from "../lib/useRole";
import { getTotalUnreadCount, onChannelRead } from "./chat/unread";
import { isActive, LEAD_NAV, MEMBER_NAV, SETTINGS, type Badge, type NavItem } from "./nav";

/** The side menu. On phones it slides in; Topbar's menu button opens it. */
export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const workspace = useWorkspace();
  const { isManager } = useRole();
  const [counts, setCounts] = useState<Record<Badge, number>>({ chat: 0, check: 0, followups: 0 });

  const refresh = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const [chat, check, followups] = await Promise.all([
        getTotalUnreadCount(session.user.id),
        supabase.from("items").select("id", { count: "exact", head: true }).in("review_state", ["pending_review", "quarantined"]),
        supabase.from("escalation_logs").select("id", { count: "exact", head: true }).eq("status", "pending"),
      ]);
      setCounts({ chat, check: check.count ?? 0, followups: followups.count ?? 0 });
    } catch {
      /* keep the last numbers rather than flash them to 0 */
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh, pathname]);
  useEffect(() => onChannelRead(refresh), [refresh]);
  useEffect(() => {
    const channel = supabase
      .channel("sidebar-unread-tracker")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => refresh())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [refresh]);

  const link = (item: NavItem) => {
    const active = isActive(pathname, item.href);
    const n = item.badge ? counts[item.badge] : 0;
    return (
      <Link key={item.href} href={item.href} onClick={onClose} aria-current={active ? "page" : undefined}
        className={`flex items-center gap-3 rounded-lg px-3 py-[0.4375rem] text-[0.96875rem] transition-colors ${active ? "bg-paper font-semibold text-ink" : "text-[#c6cfea] hover:bg-paper/10 hover:text-paper"}`}>
        <item.icon size={18} className="shrink-0" aria-hidden />
        <span className="flex-1 truncate">{item.label}</span>
        {n > 0 && <span aria-label={`${n} waiting`} className="min-w-5 rounded-full bg-[#ffc845] px-1.5 text-center text-xs font-semibold text-ink">{n > 99 ? "99+" : n}</span>}
      </Link>
    );
  };

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-night/50 md:hidden" onClick={onClose} aria-hidden />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex h-dvh w-[15.5rem] flex-col bg-night text-paper transition-transform duration-200 md:static md:visible md:translate-x-0 ${open ? "translate-x-0" : "invisible -translate-x-full"}`}>
        <Link href="/" onClick={onClose} className="flex items-center gap-2.5 px-5 pt-5 pb-4">
          <ShipWheel size={28} className="shrink-0 text-[#ffc845]" aria-hidden />
          <span className="min-w-0 leading-tight">
            <span className="block text-lg font-semibold">Helm</span>
            {workspace && workspace.name !== "Helm" && <span className="block truncate text-xs text-[#a9b4d6]">{workspace.name}</span>}
          </span>
        </Link>
        {isManager && (
          <Link href="/upload" onClick={onClose} className="mx-3 mb-3 flex items-center justify-center gap-2 rounded-full bg-brand px-4 py-2 font-semibold text-paper hover:bg-[#4169f5]">
            <Plus size={18} aria-hidden /> Add a meeting
          </Link>
        )}
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-3" style={{ scrollbarColor: "#3a456e transparent" }}>
          {(isManager ? LEAD_NAV : MEMBER_NAV).map((g, i) => (
            <div key={g.name ?? i} className={i ? "mt-4" : ""}>
              {g.name && <p className="px-3 pb-1 text-xs text-[#a9b4d6]">{g.name}</p>}
              {g.items.map(link)}
            </div>
          ))}
        </nav>
        <div className="border-t border-paper/10 px-3 py-3">{link(SETTINGS)}</div>
      </aside>
    </>
  );
}
