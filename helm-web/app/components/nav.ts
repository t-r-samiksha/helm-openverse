import { BarChart3, Calendar, Gavel, House, ListTodo, MailCheck, MessageSquare, Mic, Settings, ShieldCheck, Swords, Target, Users, type LucideIcon } from "lucide-react";

export type Badge = "chat" | "check" | "followups";
export type NavItem = { label: string; href: string; icon: LucideIcon; badge?: Badge };
export type NavGroup = { name?: string; items: NavItem[] };

const CHAT: NavItem = { label: "Chat", href: "/chat", icon: MessageSquare, badge: "chat" };
const PROOF: NavGroup = { name: "See for yourself", items: [
  { label: "Try to fool Helm", href: "/challenge", icon: Swords },
  { label: "Scorecard", href: "/scorecard", icon: Target },
] };

/** The side menu for team leads. */
export const LEAD_NAV: NavGroup[] = [
  { items: [
    { label: "Home", href: "/", icon: House },
    { label: "Tasks", href: "/items", icon: ListTodo },
    { label: "Meetings", href: "/meetings", icon: Mic },
    { label: "Decisions", href: "/decisions", icon: Gavel },
    { label: "Calendar", href: "/calendar", icon: Calendar },
    CHAT,
  ] },
  { name: "Waiting for you", items: [
    { label: "To check", href: "/review", icon: ShieldCheck, badge: "check" },
    { label: "Follow-ups", href: "/followups", icon: MailCheck, badge: "followups" },
  ] },
  { name: "Your team", items: [
    { label: "People", href: "/team", icon: Users },
    { label: "Reports", href: "/reports", icon: BarChart3 },
  ] },
  PROOF,
];

/** Members see their own work, not the team's queues. */
export const MEMBER_NAV: NavGroup[] = [
  { items: [
    { label: "Home", href: "/", icon: House },
    { label: "My tasks", href: "/items", icon: ListTodo },
    { label: "Meetings", href: "/meetings", icon: Mic },
    { label: "Decisions", href: "/decisions", icon: Gavel },
    { label: "Calendar", href: "/calendar", icon: Calendar },
    CHAT,
  ] },
  PROOF,
];

export const SETTINGS: NavItem = { label: "Settings", href: "/settings", icon: Settings };

const TITLES: [string, string][] = [
  ["/upload", "Add a meeting"], ["/search", "Ask"], ["/settings/integrations", "Integrations"], ["/rooms", "Meeting room"], ["/observability", "System activity"], ["/workspace", "Project brief"],
  ...[...LEAD_NAV.flatMap((g) => g.items), SETTINGS].map((i): [string, string] => [i.href, i.label]),
];

export function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
/** The browser tab's name for a page. */
export function labelForPath(pathname: string): string {
  return TITLES.filter(([href]) => isActive(pathname, href)).sort((a, b) => b[0].length - a[0].length)[0]?.[1] ?? "Helm";
}
