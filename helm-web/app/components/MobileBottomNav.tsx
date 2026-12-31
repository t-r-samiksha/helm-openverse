"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, ListTodo, Menu, MessageSquare, Mic } from "lucide-react";
import { isActive } from "./nav";

const PRIMARY = [
  { label: "Home", href: "/", icon: House },
  { label: "Tasks", href: "/items", icon: ListTodo },
  { label: "Meetings", href: "/meetings", icon: Mic },
  { label: "Chat", href: "/chat", icon: MessageSquare },
];
const tab = "flex flex-1 flex-col items-center gap-0.5 py-2 text-xs";

/** Bottom menu on phones. "More" opens the full side menu. */
export default function MobileBottomNav({ onMore }: { onMore: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-page md:hidden">
      {PRIMARY.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`${tab} ${active ? "font-semibold text-brand" : "text-soft"}`}><Icon size={21} aria-hidden />{label}</Link>;
      })}
      <button onClick={onMore} className={`${tab} text-soft`}><Menu size={21} aria-hidden />More</button>
    </nav>
  );
}
