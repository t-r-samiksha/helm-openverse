"use client";

import { useRef, useState } from "react";
import { SendHorizontal } from "lucide-react";

export default function MessageComposer({
  to,
  onSend,
  onTyping,
}: {
  to: string;
  onSend: (text: string) => void | Promise<void>;
  onTyping?: (typing: boolean) => void;
}) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setText(e.target.value);
    onTyping?.(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => onTyping?.(false), 2000);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    onTyping?.(false);
    setText("");
    setSending(true);
    try {
      await onSend(trimmed);
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="px-4 pb-5 md:px-8">
      <div className="flex items-center gap-2 rounded-full border border-line-2 bg-page py-1.5 pr-1.5 pl-5 focus-within:border-brand">
        <input value={text} onChange={handleChange} placeholder={`Message ${to}`} aria-label={`Message ${to}`} className="min-w-0 flex-1 bg-transparent py-1.5 text-ink outline-none placeholder:text-soft" />
        <button disabled={!text.trim() || sending} className="rounded-full bg-brand p-2.5 text-paper hover:bg-brand-deep disabled:bg-fill-2" aria-label="Send"><SendHorizontal size={18} /></button>
      </div>
    </form>
  );
}
