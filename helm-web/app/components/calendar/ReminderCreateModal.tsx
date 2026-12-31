"use client";
import { apiFetch } from "@/app/lib/apiFetch";

import { useState } from "react";
import { btn, Dialog, field, Problem } from "../ui";

/** A reminder always belongs to a task, so picking one is required. */
export default function ReminderCreateModal({
  items = [],
  onClose,
  onCreated,
}: {
  items?: { id: string; text: string }[];
  onClose: () => void;
  onCreated?: () => void;
}) {
  const [message, setMessage] = useState("");
  const [remindAt, setRemindAt] = useState("");
  const [itemId, setItemId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!message.trim() || !remindAt || !itemId) return;
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item_id: itemId,
          remind_at: new Date(remindAt).toISOString(),
          message: message.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save the reminder.");
        return;
      }
      onCreated?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the reminder.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog title="Remind me about a task" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {error && <Problem>{error}</Problem>}
        <label className="block text-sm font-medium text-ink">Task
          <select value={itemId} onChange={(e) => setItemId(e.target.value)} className={`${field} mt-1.5`}>
            <option value="">Pick a task</option>
            {items.map((it) => <option key={it.id} value={it.id}>{it.text.length > 60 ? `${it.text.slice(0, 60)}...` : it.text}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">What should it say?<input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Call the sound vendor" className={`${field} mt-1.5`} /></label>
        <label className="block text-sm font-medium text-ink">When?<input type="datetime-local" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} className={`${field} mt-1.5`} /></label>
        <button disabled={saving || !message.trim() || !remindAt || !itemId} className={`${btn.primary} w-full`}>{saving ? "Saving..." : "Remind me"}</button>
      </form>
    </Dialog>
  );
}
