import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * DMs and private channels: members only. A non-DM channel with no recorded
 * members is an open, project-wide channel. Same rule as can_access_channel()
 * in supabase/security.sql.
 */
export async function visibleChannelIds(db: SupabaseClient, userId: string, ids?: string[]): Promise<Set<string>> {
  let cq = db.from("channels").select("id, is_dm");
  let mq = db.from("channel_members").select("channel_id, user_id");
  if (ids) {
    cq = cq.in("id", ids);
    mq = mq.in("channel_id", ids);
  }
  const [{ data: channels, error: e1 }, { data: members, error: e2 }] = await Promise.all([cq, mq]);
  if (e1 || e2) throw new Error((e1 ?? e2)!.message);
  const hasMembers = new Set((members ?? []).map((m) => m.channel_id));
  const mine = new Set((members ?? []).filter((m) => m.user_id === userId).map((m) => m.channel_id));
  return new Set(
    (channels ?? []).filter((c) => mine.has(c.id) || (!c.is_dm && !hasMembers.has(c.id))).map((c) => c.id)
  );
}
