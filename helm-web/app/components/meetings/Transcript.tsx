"use client";

import { useEffect, useRef } from "react";
import { Avatar } from "../ui";

export type Line = { at: string | null; who: string | null; text: string };

/** "[00:03] Priya: hello" lines. Lines without a speaker continue the one before. */
export function linesOf(transcript: string): Line[] {
  return transcript.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^(?:\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*)?(?:([\p{L}][\p{L}\p{N} .'-]{0,40}?):\s+)?(.*)$/u);
    return { at: m?.[1] ?? null, who: m?.[2] ?? null, text: m?.[3] ?? l };
  });
}
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The line a quote was taken from, or -1. */
export function lineOf(lines: Line[], quote: string | null): number {
  const q = plain(quote ?? "");
  if (q.length < 4) return -1;
  const exact = lines.findIndex((l) => plain(l.text).includes(q));
  return exact >= 0 ? exact : lines.findIndex((l) => plain(l.text).length > 12 && q.includes(plain(l.text)));
}

function Words({ text, quote }: { text: string; quote?: string }) {
  if (!quote) return <>{text}</>;
  const at = text.toLowerCase().indexOf(quote.trim().toLowerCase().replace(/[.?!]+$/, ""));
  if (at < 0) return <span className="said">{text}</span>;
  const end = at + quote.trim().replace(/[.?!]+$/, "").length;
  return <>{text.slice(0, at)}<span className="said">{text.slice(at, end)}</span>{text.slice(end)}</>;
}

/** The conversation, with every line that became a task or decision marked. */
export default function Transcript({ lines, quotes, active, onPick }: { lines: Line[]; quotes: Map<number, string>; active: number; onPick: (line: number) => void }) {
  const box = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (active < 0) return;
    const row = box.current?.children[active] as HTMLElement | undefined;
    const list = box.current;
    if (row && list) list.scrollTo({ top: row.offsetTop - list.clientHeight / 2 + row.clientHeight / 2, behavior: "smooth" });
  }, [active]);
  return (
    <ol ref={box} className="relative max-h-[32rem] overflow-y-auto rounded-2xl bg-panel p-2.5 lg:max-h-[calc(100dvh-12rem)]">
      {lines.map((l, i) => {
        const quote = quotes.get(i);
        const body = (
          <>
            <Avatar name={l.who} size={28} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2 text-sm"><b className="font-semibold text-ink">{l.who ?? "Someone"}</b>{l.at && <span className="text-soft tabular-nums">{l.at}</span>}</span>
              <span className={`block text-ink ${quote ? "leading-loose" : ""}`}><Words text={l.text} quote={quote} /></span>
            </span>
          </>
        );
        const look = `flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left ${i === active ? "bg-page ring-2 ring-brand" : ""}`;
        return <li key={i}>{quote ? <button onClick={() => onPick(i)} className={`${look} hover:bg-page`}>{body}</button> : <div className={look}>{body}</div>}</li>;
      })}
    </ol>
  );
}
