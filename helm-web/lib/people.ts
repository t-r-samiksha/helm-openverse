import { supabase } from "@/lib/db";

/**
 * Where to write to a task's owner. Only someone in the same workspace who has
 * confirmed their address gets mail: an address typed into a task is never used.
 */
export async function ownerAddress(item: { owner?: string | null; owner_id?: string | null; owner_email?: string | null }, workspace?: string | null): Promise<string | null> {
  const people = () => {
    const q = supabase.from("users").select("id, email");
    return workspace ? q.eq("project_id", workspace) : q;
  };
  let hits: { id: string; email: string }[] = [];
  if (item.owner_id) hits = (await people().eq("id", item.owner_id)).data ?? [];
  if (!hits.length && item.owner_email) hits = (await people().eq("email", item.owner_email)).data ?? [];
  if (!hits.length && item.owner) hits = (await people().ilike("name", item.owner.replace(/[%_\\]/g, "\\$&")).limit(2)).data ?? [];
  if (hits.length !== 1) return null; // nobody, or two people with one name
  const { data } = await supabase.auth.admin.getUserById(hits[0].id);
  return data.user?.email_confirmed_at ? hits[0].email : null;
}
