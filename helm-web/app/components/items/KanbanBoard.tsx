"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { apiFetch } from "@/app/lib/apiFetch";
import { supabase } from "@/lib/supabase";
import { KANBAN_COLUMNS, type Item, type ItemStatus } from "../types";
import TrustScoreBadge from "../TrustScoreBadge";
import { Avatar, Due, Toast } from "../ui";

const DOT: Record<ItemStatus, string> = { open: "#8fa8f7", in_progress: "#2b55e8", at_risk: "#e39a1c", blocked: "#d4483f", done: "#1f9d6c" };

/** A card's face, also drawn while it is being dragged. */
function Face({ item }: { item: Item }) {
  const done = item.status === "done";
  return (
    <>
      <p className={`line-clamp-4 text-[0.9375rem] leading-snug ${done ? "text-soft line-through" : "text-ink"}`}>{item.text}</p>
      <div className="mt-3 flex items-center gap-2 text-sm text-soft">
        <Avatar name={item.owner} size={22} />
        <span className="min-w-0 flex-1 truncate"><Due item={item} /></span>
        <TrustScoreBadge score={item.trust_score} />
      </div>
    </>
  );
}

function Card({ item }: { item: Item }) {
  const router = useRouter();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id });
  const open = () => router.push(`/items/${item.id}`);
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} role="link" aria-label={`${item.text} ${item.owner ?? "No owner"}`} onClick={open} onKeyDown={(e) => e.key === "Enter" && open()}
      className={`cursor-grab rounded-xl bg-page p-3.5 shadow-[0_1px_2px_#131a3518] select-none hover:shadow-[0_0.3rem_1rem_#131a3522] active:cursor-grabbing ${isDragging ? "opacity-30" : ""}`}>
      <Face item={item} />
    </div>
  );
}

function Column({ status, label, items }: { status: ItemStatus; label: string; items: Item[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section ref={setNodeRef} aria-label={label} className={`flex min-h-64 w-72 shrink-0 flex-col rounded-2xl p-2.5 transition-colors xl:w-auto xl:min-w-0 xl:flex-1 ${isOver ? "bg-brand-tint ring-2 ring-brand" : "bg-panel"}`}>
      <h2 className="flex items-center gap-2 px-1.5 pt-1 pb-3 text-[0.9375rem] font-semibold text-ink">
        <span className="size-2.5 rounded-full" style={{ background: DOT[status] }} aria-hidden />{label}<span className="ml-auto font-medium text-soft">{items.length}</span>
      </h2>
      <div className="flex-1 space-y-2.5">{items.map((i) => <Card key={i.id} item={i} />)}</div>
    </section>
  );
}

/** Drag a card to change its status. The move is undone if it cannot be saved. */
export default function KanbanBoard({ initialItems }: { initialItems: Item[] }) {
  const [items, setItems] = useState(initialItems);
  const [active, setActive] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }));

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setItems(initialItems), [initialItems]);

  const setStatus = (id: string, status: ItemStatus) => setItems((all) => all.map((i) => (i.id === id ? { ...i, status } : i)));
  const say = (kind: "ok" | "err", text: string) => { setToast({ kind, text }); setTimeout(() => setToast(null), 5000); };

  async function drop(e: DragEndEvent) {
    setActive(null);
    const id = String(e.active.id);
    const to = e.over?.id as ItemStatus | undefined;
    const item = items.find((i) => i.id === id);
    if (!to || !item || item.status === to) return;
    setStatus(id, to);
    let saved = false;
    if (to === "done") {
      // Finishing a task can free others, so it goes through the server.
      const res = await apiFetch(`/api/items/${id}/complete`, { method: "POST" }).catch(() => null);
      const freed: { id: string }[] = res?.ok ? (await res.json()).released ?? [] : [];
      saved = !!res?.ok;
      freed.forEach((f) => setStatus(f.id, "open"));
      if (freed.length) say("ok", freed.length === 1 ? "Done. One waiting task is free to start." : `Done. ${freed.length} waiting tasks are free to start.`);
    } else {
      saved = !(await supabase.from("items").update({ status: to }).eq("id", id)).error;
    }
    if (!saved) {
      setStatus(id, item.status);
      say("err", "That move was not saved. Please try again.");
    }
  }

  const dragged = items.find((i) => i.id === active);
  return (
    <>
      <DndContext sensors={sensors} onDragStart={(e) => setActive(String(e.active.id))} onDragEnd={drop} onDragCancel={() => setActive(null)}>
        <div className="-mx-4 flex items-stretch gap-3 overflow-x-auto px-4 pb-4 md:-mx-10 md:px-10 xl:mx-0 xl:overflow-visible xl:px-0">
          {KANBAN_COLUMNS.map((c) => <Column key={c.status} {...c} items={items.filter((i) => i.status === c.status)} />)}
        </div>
        <DragOverlay>{dragged && <div className="w-64 rotate-2 cursor-grabbing rounded-xl bg-page p-3.5 shadow-2xl ring-2 ring-brand"><Face item={dragged} /></div>}</DragOverlay>
      </DndContext>
      {toast && <Toast kind={toast.kind}>{toast.text}</Toast>}
    </>
  );
}
