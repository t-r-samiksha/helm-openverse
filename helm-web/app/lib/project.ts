"use client";
import { useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";

export type Workspace = { id: string; name: string; isDemo: boolean; inviteCode: string | null };

const FIRST = "a1b2c3d4-0000-0000-0000-000000000001";
/** The signed-in person's workspace. AppShell sets it before any page renders. */
export let PROJECT_ID = FIRST;

let current: Workspace | null = null;
const listeners = new Set<() => void>();
function set(next: Workspace | null) {
  current = next;
  PROJECT_ID = next?.id ?? FIRST;
  listeners.forEach((l) => l());
}

export function useWorkspace(): Workspace | null {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => current, () => null);
}

export async function loadWorkspace(userId: string): Promise<void> {
  const { data, error } = await supabase.from("users").select("project_id, projects(id, name, is_demo, invite_code)").eq("id", userId).maybeSingle();
  if (error && error.code !== "42703" && error.code !== "PGRST200") throw new Error(error.message);
  const p = data?.projects as unknown as { id: string; name: string; is_demo: boolean; invite_code: string } | null;
  // Before supabase/workspaces.sql has been run there is one workspace.
  set(p ? { id: p.id, name: p.name, isDemo: p.is_demo, inviteCode: p.invite_code } : { id: FIRST, name: "Helm", isDemo: false, inviteCode: null });
}

export function renameWorkspace(name: string) {
  if (current) set({ ...current, name });
}

/** Signs out on this device only: demo visitors share an account. */
export async function signOut() {
  await supabase.auth.signOut({ scope: "local" });
  try { ["helm_role", "helm_name"].forEach((k) => localStorage.removeItem(k)); } catch { /* storage blocked */ }
  set(null);
}
