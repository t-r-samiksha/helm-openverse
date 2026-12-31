"use client";

import { useEffect, useRef } from "react";
import { Avatar } from "../ui";
import type { Message } from "./types";

const day = (iso: string) => new Date(iso).toDateString();
const dayName = (iso: string) => day(iso) === new Date().toDateString() ? "Today" : new Date(iso).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });

/** The conversation, newest at the bottom. Runs of messages from one person share a name. */
export default function MessageThread({ messages, currentUserId }: { messages: Message[]; currentUserId: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [messages]);

  if (messages.length === 0) return <p className="m-auto px-6 text-center text-soft">No messages yet. Say hello.</p>;

  return (
    <div ref={box} className="flex-1 overflow-y-auto px-4 pb-2 md:px-8">
      {messages.map((m, i) => {
        const mine = m.sender_id === currentUserId;
        const newDay = i === 0 || day(messages[i - 1].created_at) !== day(m.created_at);
        const first = newDay || messages[i - 1].sender_id !== m.sender_id;
        return (
          <div key={m.id}>
            {newDay && <p className="mt-6 text-center text-sm text-soft">{dayName(m.created_at)}</p>}
            <div className={`flex gap-3 ${first ? "mt-5" : "mt-1"} ${mine ? "justify-end" : ""}`}>
              {!mine && <span className="w-8 shrink-0">{first && <Avatar name={m.sender_name} size={32} />}</span>}
              <div className="max-w-[min(75%,38rem)]">
                {first && <p className={`mb-1 text-sm text-soft ${mine ? "text-right" : ""}`}>{!mine && <span className="mr-2 font-semibold text-ink">{m.sender_name}</span>}{new Date(m.created_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</p>}
                <p className={`w-fit rounded-2xl px-4 py-2 break-words whitespace-pre-line ${mine ? "ml-auto bg-brand text-paper" : "bg-panel text-ink"}`}>{m.text}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
