"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Gauge, Plug } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { renameWorkspace, useWorkspace } from "../lib/project";
import InviteCard from "../components/settings/InviteCard";
import { Avatar, btn, field, Loading, Page, Problem, Toast } from "../components/ui";
import { useRole } from "../lib/useRole";

type Project = { id: string; name: string; description: string | null };
type User = { id: string; name: string; email: string; role: string };

const ROLES: Record<string, string> = { employee: "Team member", manager: "Manager", vp: "Head" };

export default function SettingsPage() {
  const demo = useWorkspace()?.isDemo ?? false;
  const { isManager, email } = useRole();
  const [project, setProject] = useState<Project | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [savingProject, setSavingProject] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);

  function flash(text: string, ok = true) {
    setToast({ text, ok });
    setTimeout(() => setToast(null), 4000);
  }

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const usersRes = await supabase.from("users").select("id, name, email, role").order("name");
      if (usersRes.error) throw new Error(usersRes.error.message);

      // The `description` column may not exist in this DB yet — fall back to the
      // columns that always exist instead of erroring the whole page.
      let projErr: string | null = null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let projRow: any = null;
      const withDesc = await supabase.from("projects").select("id, name, description").limit(1);
      if (withDesc.error && /description/.test(withDesc.error.message)) {
        const basic = await supabase.from("projects").select("id, name").limit(1);
        projRow = basic.data?.[0] ?? null;
        projErr = basic.error?.message ?? null;
      } else {
        projRow = withDesc.data?.[0] ?? null;
        projErr = withDesc.error?.message ?? null;
      }
      if (projErr) throw new Error(projErr);

      const proj = projRow ? ({ description: null, ...projRow } as Project) : null;
      setProject(proj);
      setName(proj?.name ?? "");
      setDescription(proj?.description ?? "");
      setUsers((usersRes.data as User[]) ?? []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load the settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Initial data fetch on mount is a legitimate effect use.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  async function saveProject() {
    if (!project) return;
    setSavingProject(true);
    let { error } = await supabase
      .from("projects")
      .update({ name: name.trim(), description: description.trim() || null })
      .eq("id", project.id);
    // Retry without description if that column hasn't been added to the DB yet.
    if (error && /description/.test(error.message)) {
      ({ error } = await supabase.from("projects").update({ name: name.trim() }).eq("id", project.id));
    }
    setSavingProject(false);
    if (!error) renameWorkspace(name.trim());
    flash(error ? "Could not save. Please try again." : "Saved.", !error);
  }

  async function changeRole(userId: string, role: string) {
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
    const before = users.find((u) => u.id === userId)?.role;
    const { data, error } = await supabase.from("users").update({ role }).eq("id", userId).select("id");
    if (!error && data?.length) return flash("Role changed.");
    setUsers((prev) => prev.map((u) => (u.id === userId && before ? { ...u, role: before } : u)));
    flash("You can't change this role.", false);
  }

  async function removeUser(user: User) {
    if (!confirm(`Remove ${user.name} from the workspace?`)) return;
    const { data, error } = await supabase.from("users").delete().eq("id", user.id).select("id");
    if (error || !data?.length) {
      flash("Could not remove this person.", false);
      return;
    }
    setUsers((prev) => prev.filter((u) => u.id !== user.id));
    flash(`${user.name} was removed.`);
  }

  if (loading) return <Page title="Settings"><Loading /></Page>;
  if (loadError) return <Page title="Settings"><Problem retry={load}>Could not load the settings.</Problem></Page>;
  const lead = isManager;

  return (
    <Page title="Settings" intro={demo ? "This is the shared demo, so changes are turned off here." : undefined}>
      <Section title="Workspace" note="Its name shows in the menu, the reports and invites.">
        <form className="max-w-lg space-y-4" onSubmit={(e) => { e.preventDefault(); saveProject(); }}>
          <label className="block text-sm font-medium text-ink">Name<input value={name} disabled={demo || !lead} onChange={(e) => setName(e.target.value)} className={`${field} mt-1.5`} /></label>
          <label className="block text-sm font-medium text-ink">What does this team do?<textarea value={description} disabled={demo || !lead} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="We run the college tech fest." className={`${field} mt-1.5`} /></label>
          {lead && <button disabled={savingProject || demo || !name.trim()} className={btn.primary}>{savingProject ? "Saving..." : "Save"}</button>}
        </form>
      </Section>

      <Section title="People" note={`${users.length} in this workspace.`}>
        <InviteCard />
        <ul className="divide-y divide-line">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar name={u.name} size={36} />
              <div className="min-w-48 flex-1"><p className="truncate font-medium text-ink">{u.name}</p><p className="truncate text-sm text-soft">{u.email}</p></div>
              {lead && !demo ? (
                <>
                  <select value={u.role} aria-label={`Role of ${u.name}`} onChange={(e) => changeRole(u.id, e.target.value)} className={`${field} !w-auto`}>
                    {Object.entries(ROLES).map(([r, label]) => <option key={r} value={r}>{label}</option>)}
                  </select>
                  <button onClick={() => removeUser(u)} className={`${btn.danger} ${u.email === email ? "invisible" : ""}`}>Remove</button>
                </>
              ) : <span className="text-sm text-soft">{ROLES[u.role] ?? u.role}</span>}
            </li>
          ))}
        </ul>
      </Section>

      {lead && (
        <Section title="More">
          <ul className="space-y-3">
            {MORE.map(({ href, icon: Icon, name, note }) => (
              <li key={href}>
                <Link href={href} className="flex items-center gap-4 rounded-2xl bg-panel px-5 py-4 hover:bg-fill">
                  <Icon size={21} className="text-brand" aria-hidden />
                  <span className="flex-1"><span className="block font-semibold text-ink">{name}</span><span className="text-sm text-soft">{note}</span></span>
                  <ChevronRight size={18} className="text-soft" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {toast && <Toast kind={toast.ok ? "ok" : "err"}>{toast.text}</Toast>}
    </Page>
  );
}

const MORE = [
  { href: "/settings/integrations", icon: Plug, name: "Connected tools", note: "Jira, Asana, Linear, Slack and Microsoft Teams" },
  { href: "/observability", icon: Gauge, name: "Under the hood", note: "Every AI call, what is running, and how your data is kept" },
];

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-t border-line py-8 first:border-0 first:pt-0 md:grid-cols-[14rem_1fr]">
      <div><h2 className="text-lg font-semibold text-ink">{title}</h2>{note && <p className="text-sm text-soft">{note}</p>}</div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
