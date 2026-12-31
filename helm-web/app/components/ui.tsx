/** The building blocks every page in the app is made of. */
import Link from "next/link";
import { ArrowLeft, X } from "lucide-react";
import { useEffect, useRef } from "react";

// -- Buttons ------------------------------------------------------------------
const base = "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50";
export const btn = {
  primary: `${base} bg-brand text-paper hover:bg-brand-deep`,
  second: `${base} bg-fill text-ink hover:bg-fill-2`,
  quiet: `${base} text-soft hover:bg-fill hover:text-ink`,
  danger: `${base} text-bad hover:bg-bad-tint`,
};
export const field = "block w-full rounded-lg border border-line-2 bg-page px-3 py-2 text-sm text-ink placeholder:text-soft focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand";

// -- Page ---------------------------------------------------------------------
export function Page({ title, intro, actions, back, wide, children }: {
  title: React.ReactNode; intro?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string }; wide?: boolean; children: React.ReactNode;
}) {
  return (
    <div className={`mx-auto px-4 py-7 md:px-10 md:py-9 ${wide ? "max-w-[88rem]" : "max-w-5xl"}`}>
      {back && <Link href={back.href} className="mb-4 inline-flex items-center gap-1.5 text-sm text-soft hover:text-ink"><ArrowLeft size={16} aria-hidden />{back.label}</Link>}
      <header className="mb-7 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] leading-tight font-semibold text-ink md:text-[2rem]">{title}</h1>
          {intro && <p className="mt-1.5 max-w-[62ch] text-soft">{intro}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line-2 px-6 py-14 text-center">
      <p className="text-lg font-semibold text-ink">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-[48ch] text-soft">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Problem({ children, retry }: { children: React.ReactNode; retry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-bad-tint px-4 py-3 text-sm text-bad">
      <span>{children}</span>
      {retry && <button onClick={retry} className="font-semibold underline underline-offset-4">Try again</button>}
    </div>
  );
}

export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="space-y-3">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-panel" />)}
    </div>
  );
}

export function Toast({ kind = "ok", children }: { kind?: "ok" | "err"; children: React.ReactNode }) {
  return <div role="status" className={`fixed right-4 bottom-20 z-50 max-w-sm rounded-xl px-4 py-3 text-sm font-medium text-paper shadow-xl md:right-8 md:bottom-8 ${kind === "ok" ? "bg-night" : "bg-bad"}`}>{children}</div>;
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("input, select, textarea")?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); before?.focus(); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-night/50 p-4" onClick={onClose}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-page p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold text-ink">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-soft hover:bg-fill hover:text-ink"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// -- People -------------------------------------------------------------------
const KNOWN: Record<string, string> = { priya: "#ffc845", rahul: "#5fb4ff", ananya: "#ff8a9f" };
const COLORS = ["#5fd6b0", "#c3a6ff", "#ffad70", "#8fd0ff", "#f59ad0", "#b7dc6a", "#ffd05f", "#9fb3ff"];
export function colorOf(name: string): string {
  const key = name.trim().toLowerCase();
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return KNOWN[key.split(" ")[0]] ?? COLORS[h % COLORS.length];
}
export function Avatar({ name, size = 26 }: { name: string | null; size?: number }) {
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-ink" style={{ width: size, height: size, fontSize: size * 0.46, background: name ? colorOf(name) : "var(--color-fill-2)" }}>
      {name ? name.trim()[0]?.toUpperCase() : "?"}
    </span>
  );
}
export function Who({ name, size = 22 }: { name: string | null; size?: number }) {
  return <span className="inline-flex min-w-0 items-center gap-1.5"><Avatar name={name} size={size} /><span className="truncate">{name || "No owner"}</span></span>;
}

/** The exact words, marked. */
export function Said({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <q className={`leading-loose ${className}`} style={{ quotes: "none" }}><span className="said">{children}</span></q>;
}

// -- Dates --------------------------------------------------------------------
const DAY = 86_400_000;
/** Today as yyyy-mm-dd where the reader is. */
export const isoToday = (plus = 0) => new Date(Date.now() + plus * DAY).toLocaleDateString("en-CA");
export const daysTo = (iso: string) => Math.round((Date.parse(iso.slice(0, 10)) - Date.parse(isoToday())) / DAY);
export const niceDate = (iso: string, weekday = true) =>
  // A plain day stays that day; a moment is shown on the reader's own day.
  new Date(/T(?!00:00:00)/.test(iso) ? iso : `${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(weekday && { weekday: "short" }) });

type Dated = { deadline_iso?: string | null; deadline_raw?: string | null; status: string };
export const isLate = (i: Dated) => i.status !== "done" && !!i.deadline_iso && daysTo(i.deadline_iso) < 0;
export function Due({ item }: { item: Dated }) {
  if (!item.deadline_iso) return item.deadline_raw ? <span>{item.deadline_raw}</span> : null;
  const d = daysTo(item.deadline_iso);
  if (item.status === "done") return <span>{niceDate(item.deadline_iso, false)}</span>;
  if (d < 0) return <span className="font-medium text-bad">{-d === 1 ? "1 day late" : `${-d} days late`}</span>;
  if (d <= 1) return <span className="font-medium text-warn">{d === 0 ? "Due today" : "Due tomorrow"}</span>;
  return <span>{niceDate(item.deadline_iso)}</span>;
}
