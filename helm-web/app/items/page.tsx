"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import KanbanBoard from "../components/items/KanbanBoard";
import type { Item, ItemStatus } from "../components/types";
import { Avatar, btn, Empty, Loading, Page, Problem, Toast } from "../components/ui";
import { useRole } from "../lib/useRole";

export default function TasksPage() {
  return <Suspense><Tasks /></Suspense>;
}

function Tasks() {
  const { name, isManager, loading } = useRole();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState(false);
  const [who, setWho] = useState<string | null>(useSearchParams().get("who"));
  const [denied, setDenied] = useState("");

  async function load() {
    const { data, error } = await supabase.from("items").select("*").eq("type", "action_item").eq("review_state", "auto").order("deadline_iso", { ascending: true, nullsFirst: false });
    setError(!!error);
    setItems((data as Item[]) ?? []);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // Left by useManagerGuard when a member opens a lead's page.
    const msg = sessionStorage.getItem("helm_denied");
    if (!msg) return;
    sessionStorage.removeItem("helm_denied");
    setDenied(msg);
    setTimeout(() => setDenied(""), 4000);
  }, []);

  const move = (id: string, status: ItemStatus) => setItems((all) => all && all.map((i) => (i.id === id ? { ...i, status } : i)));
  const same = (a: string | null, b: string) => (a ?? "").toLowerCase() === b.toLowerCase();
  const people = useMemo(() => [...new Set((items ?? []).map((i) => i.owner).filter((o): o is string => !!o))].sort(), [items]);
  const shown = useMemo(() => (items ?? []).filter((i) => (isManager ? !who || same(i.owner, who) : same(i.owner, name))), [items, isManager, who, name]);

  return (
    <Page wide title={isManager ? "Tasks" : "My tasks"} intro="Drag a card to move it, or open it to see the words behind it."
      actions={isManager && people.length > 1 && (
        <div role="group" aria-label="Show one person" className="flex flex-wrap items-center gap-1.5">
          <button onClick={() => setWho(null)} aria-pressed={!who} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${!who ? "bg-night text-paper" : "text-soft hover:bg-fill"}`}>Everyone</button>
          {people.map((p) => (
            <button key={p} onClick={() => setWho(who === p ? null : p)} aria-pressed={who === p} className={`flex items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-sm font-semibold ${who === p ? "bg-night text-paper" : "text-soft hover:bg-fill"}`}><Avatar name={p} size={24} />{p}</button>
          ))}
        </div>
      )}>
      {error ? <Problem retry={load}>Could not load the tasks.</Problem>
        : items === null || loading ? <Loading />
        : shown.length === 0 ? (
          <Empty title={isManager ? "No tasks yet" : "No tasks for you yet"} action={isManager && !who && <Link href="/upload" className={btn.primary}>Add a meeting</Link>}>
            {isManager ? "Add a meeting and Helm will find what everyone promised." : "When someone gives you a task in a meeting, it shows up here."}
          </Empty>
        ) : <KanbanBoard items={shown} onMove={move} />}
      {denied && <Toast kind="err">{denied}</Toast>}
    </Page>
  );
}
