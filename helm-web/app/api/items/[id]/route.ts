import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/db";
import { resolveDeadline } from "@/lib/deadline";
import { ownerResolver } from "@/lib/pipeline";


// GET /api/items/[id] — full item detail with meeting, contradictions, and dependency items
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const { data: item, error } = await supabase
      .from("items")
      .select(
        `*, meetings(id, title, date, transcript_text)`
      )
      .eq("id", id)
      .single();

    if (error || !item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    // Contradictions involving this item (either as item_a or item_b)
    const [{ data: contraA }, { data: contraB }] = await Promise.all([
      supabase.from("contradictions").select("*").eq("item_a_id", id),
      supabase.from("contradictions").select("*").eq("item_b_id", id),
    ]);
    const contradictions = [...(contraA || []), ...(contraB || [])];

    // Resolve depends_on item IDs to full items
    const dependsOnIds: string[] = item.depends_on || [];
    let dependsOnItems: any[] = [];
    if (dependsOnIds.length > 0) {
      const { data: deps } = await supabase
        .from("items")
        .select("id, text, type, owner, status, deadline_raw")
        .in("id", dependsOnIds);
      dependsOnItems = deps || [];
    }

    return NextResponse.json({
      item,
      contradictions,
      depends_on_items: dependsOnItems,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PATCH /api/items/[id] — update item fields
// Body can include: text, owner, deadline_raw, deadline_iso, status, depends_on
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await req.json();
    const allowed = [
      "text", "owner", "deadline_raw", "deadline_iso", "status", "depends_on",
      // Owner-conflict resolution from /review: assign the right user + clear the flag.
      "owner_id", "review_state", "review_reason",
    ];
    // These may not exist in older DBs — drop them and retry if the column is missing.
    const optional = new Set(["owner_email", "owner_id", "review_reason"]);
    const updates: Record<string, any> = {};
    for (const key of allowed) {
      if (key in body) updates[key] = body[key];
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    const itemId = (await params).id;

    // The address always comes from the workspace's own people, never the browser.
    if (updates.owner_id) {
      const { data: person } = await supabase.from("users").select("id, name, email").eq("id", updates.owner_id).maybeSingle();
      if (!person) return NextResponse.json({ error: "That person is not in this workspace." }, { status: 400 });
      Object.assign(updates, { owner: person.name, owner_email: person.email });
    } else if ("owner" in updates) {
      const { data: before } = await supabase.from("items").select("owner").eq("id", itemId).maybeSingle();
      if (before?.owner !== updates.owner) {
        const { owner_id, owner_email } = (await ownerResolver())(updates.owner);
        Object.assign(updates, { owner_id, owner_email });
      }
    }

    // Keep the calendar date in step with the words, or at-risk alerts would
    // keep using the old deadline.
    if ("deadline_raw" in updates && !("deadline_iso" in updates)) {
      const { data: row } = await supabase
        .from("items")
        .select("meetings(date)")
        .eq("id", itemId)
        .maybeSingle();
      const m = (Array.isArray(row?.meetings) ? row?.meetings[0] : row?.meetings) as { date?: string } | null;
      updates.deadline_iso = resolveDeadline(updates.deadline_raw, m?.date || new Date());
    }
    let { data, error } = await supabase
      .from("items")
      .update(updates)
      .eq("id", itemId)
      .select()
      .single();

    if (error && /Could not find/.test(error.message)) {
      const safe: Record<string, any> = {};
      for (const [k, v] of Object.entries(updates)) if (!optional.has(k)) safe[k] = v;
      ({ data, error } = await supabase
        .from("items")
        .update(safe)
        .eq("id", itemId)
        .select()
        .single());
    }

    if (error) throw new Error(error.message);
    return NextResponse.json({ item: data });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
