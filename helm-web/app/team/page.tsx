"use client";

import { useManagerGuard } from "../lib/useRole";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { Item } from "../components/types";
import { Avatar, btn, daysTo, Due, Empty, isLate, Loading, Page, Problem } from "../components/ui";

type User = { id: string; name: string; email: string; role: string; manager_id: string | null };

type TeamRow = { id: string; name: string; role: string; items: Item[] };
const ROLE: Record<string, string> = { vp: "Head", manager: "Manager", employee: "Team member" };

/** Collect all users downstream of `rootId` via manager_id (VP view). */
function downstream(rootId: string, users: User[]): User[] {
  const byManager = new Map<string, User[]>();
  for (const u of users) {
    if (!u.manager_id) continue;
    const arr = byManager.get(u.manager_id) ?? [];
    arr.push(u);
    byManager.set(u.manager_id, arr);
  }
  const out: User[] = [];
  const queue = [rootId];
  while (queue.length) {
    const id = queue.shift()!;
    for (const child of byManager.get(id) ?? []) {
      out.push(child);
      queue.push(child.id);
    }
  }
  return out;
}

export default function TeamPage() {
  useManagerGuard();
  const [rows, setRows] = useState<TeamRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data: auth } = await supabase.auth.getUser();
    const email = auth.user?.email ?? null;

    const [usersRes, itemsRes] = await Promise.all([
      supabase.from("users").select("id, name, email, role, manager_id"),
      supabase.from("items").select("*").eq("type", "action_item").eq("review_state", "auto"),
    ]);

    if (usersRes.error) {
      setError(usersRes.error.message);
      setRows([]);
      return;
    }

    const users = (usersRes.data as User[]) ?? [];
    const items = (itemsRes.data as Item[]) ?? [];
    const me = users.find((u) => u.email === email) ?? null;

    // Decide which members to show based on the viewer's role.
    let visible: User[] = [];
    if (me?.role === "vp") {
      visible = downstream(me.id, users);
    } else if (me?.role === "manager") {
      visible = users.filter((u) => u.manager_id === me.id);
    }
    // Fallback: no hierarchy configured (common in demo data) → show everyone.
    if (visible.length === 0) {
      visible = users;
    }

    // Group items by owner name and build rows.
    const byOwner = new Map<string, Item[]>();
    for (const it of items) {
      if (!it.owner) continue;
      const arr = byOwner.get(it.owner.toLowerCase()) ?? [];
      arr.push(it);
      byOwner.set(it.owner.toLowerCase(), arr);
    }

    const built: TeamRow[] = visible.map((u) => {
      return { id: u.id, name: u.name, role: u.role, items: byOwner.get((u.name ?? "").toLowerCase()) ?? [] };
    });

    setError(null);
    setRows(built);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const busyRows = (rows ?? []).filter((r) => r.items.length > 0).sort((a, b) => trouble(b) - trouble(a));
  const free = (rows ?? []).filter((r) => r.items.length === 0);

  return (
    <Page title="People" intro="What each person has promised, and who could use a hand.">
      {error ? <Problem retry={load}>Could not load your team.</Problem> : rows === null ? <Loading /> : rows.length === 0 ? (
        <Empty title="Nobody here yet" action={<Link href="/settings" className={btn.primary}>Invite your team</Link>}>Share your invite link and people will show up here.</Empty>
      ) : (
        <>
          <ul className="space-y-4">{busyRows.map((r) => <Person key={r.id} row={r} />)}</ul>
          {free.length > 0 && (
            <section className="mt-10">
              <h2 className="text-lg font-semibold text-ink">Nothing on their plate</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {free.map((r) => <li key={r.id} className="inline-flex items-center gap-2 rounded-full bg-panel py-1.5 pr-4 pl-1.5 text-sm text-ink"><Avatar name={r.name} />{r.name}</li>)}
              </ul>
            </section>
          )}
        </>
      )}
    </Page>
  );
}

const isStuck = (i: Item) => i.status === "blocked" || i.status === "at_risk";
const trouble = (r: TeamRow) => r.items.filter((i) => isLate(i)).length * 100 + r.items.filter(isStuck).length * 10 + r.items.filter((i) => i.status !== "done").length;

function Person({ row }: { row: TeamRow }) {
  const [all, setAll] = useState(false);
  const open = row.items.filter((i) => i.status !== "done").sort((a, b) => (a.deadline_iso ? daysTo(a.deadline_iso) : 999) - (b.deadline_iso ? daysTo(b.deadline_iso) : 999));
  const done = row.items.length - open.length;
  const late = open.filter((i) => isLate(i)).length;
  const stuck = open.filter((i) => isStuck(i) && !isLate(i)).length;
  const words = [late && `${late} late`, stuck && `${stuck} stuck`, open.length - late - stuck && `${open.length - late - stuck} on track`, done && `${done} done`].filter(Boolean).join(", ");
  const shown = all ? open : open.slice(0, 4);
  return (
    <li className="grid gap-x-8 gap-y-4 rounded-2xl border border-line p-5 md:grid-cols-[14rem_1fr] md:p-6">
      <div className="flex items-start gap-3">
        <Avatar name={row.name} size={44} />
        <div className="min-w-0">
          <h2 className="truncate text-lg leading-tight font-semibold text-ink">{row.name}</h2>
          <p className="text-sm text-soft">{ROLE[row.role] ?? row.role}</p>
          <p className={`mt-2 text-sm font-medium ${late ? "text-bad" : stuck ? "text-warn" : "text-ok"}`}>{words}</p>
        </div>
      </div>
      <div>
        {open.length === 0 && <p className="text-soft">Everything they promised is finished.</p>}
        <ul className="divide-y divide-line">
          {shown.map((i) => (
            <li key={i.id}>
              <Link href={`/items/${i.id}`} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 py-2.5 text-ink hover:text-brand">
                <span className="min-w-0 flex-1 basis-64">{i.text}</span>
                <span className="text-sm text-soft">{isStuck(i) && !isLate(i) ? <span className="font-medium text-warn">{i.status === "blocked" ? "Stuck" : "At risk"}</span> : <Due item={i} />}</span>
              </Link>
            </li>
          ))}
        </ul>
        {open.length > 4 && <button onClick={() => setAll(!all)} className="mt-2 text-sm font-semibold text-brand hover:underline">{all ? "Show fewer" : `Show all ${open.length}`}</button>}
      </div>
    </li>
  );
}
