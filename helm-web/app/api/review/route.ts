import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { google } from "@ai-sdk/google";
import { embed } from "ai";
import { requireLead } from "@/lib/auth";
import { resolveDeadline } from "@/lib/deadline";
import { ownerResolver } from "@/lib/pipeline";
import { upsertItemEmbeddings } from "@/lib/vector-store";
import type { Verdict } from "@/lib/verifier";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

/** Search must find the approved wording; quarantined items were never added to it. */
async function makeSearchable(id: string) {
  try {
    const { data } = await supabase.from("items").select("text").eq("id", id).single();
    if (!data) return;
    const { embedding } = await embed({ model: google.textEmbeddingModel("gemini-embedding-001"), value: data.text });
    await upsertItemEmbeddings([{ item_id: id, embedding }]);
  } catch (e) {
    // The approval itself is saved; only search is out of date.
    console.error("Could not update search for item", id, e);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireLead(req);
  if (auth.denied) return auth.denied;
  try {
    const { item_id, action, text } = await req.json();

    if (!item_id || !["accept", "edit", "fix", "discard"].includes(action)) {
      return NextResponse.json(
        { error: "item_id and action (accept | edit | fix | discard) required" },
        { status: 400 }
      );
    }

    if (action === "accept") {
      const { error } = await supabase
        .from("items")
        .update({ review_state: "auto" })
        .eq("id", item_id);
      if (error) throw new Error(error.message);
      await makeSearchable(item_id);
      await supabase.from("audit_logs").insert({
        change_type: "eval_positive_example",
        entity: item_id,
        triggered_by: "review_queue",
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "fix") {
      // The correction comes from what Helm Verifier saved, never from the browser.
      const { data: before, error: readError } = await supabase
        .from("items")
        .select("text, owner, deadline_raw, enkrypt_checks, meetings(date)")
        .eq("id", item_id)
        .single();
      if (readError) throw new Error(readError.message);
      const v = (before.enkrypt_checks as { verifier?: Verdict | null } | null)?.verifier;
      if (!v?.fix) return NextResponse.json({ error: "There is no suggested correction for this item." }, { status: 409 });
      const m = (Array.isArray(before.meetings) ? before.meetings[0] : before.meetings) as { date?: string } | null;
      const change: Record<string, unknown> = { text: v.fix, review_state: "auto", review_reason: null };
      if (v.verdict === "wrong_owner") {
        if (!v.owner) return NextResponse.json({ error: "The right owner isn't clear. Please edit this item yourself." }, { status: 409 });
        const { owner_id, owner_email } = (await ownerResolver())(v.owner);
        Object.assign(change, { owner: v.owner, owner_id, owner_email });
      }
      if (v.verdict === "wrong_deadline") {
        change.deadline_raw = v.deadline ?? null;
        change.deadline_iso = resolveDeadline(v.deadline, m?.date ?? new Date().toISOString());
      }
      const { error } = await supabase.from("items").update(change).eq("id", item_id);
      if (error) throw new Error(error.message);
      await makeSearchable(item_id);
      await supabase.from("audit_logs").insert({
        change_type: "eval_soft_negative",
        entity: item_id,
        old_value: { text: before.text, owner: before.owner, deadline: before.deadline_raw },
        new_value: change,
        triggered_by: "verifier_fix",
      });
      return NextResponse.json({ ok: true, item: change });
    }

    if (action === "edit") {
      const trimmed = (text ?? "").trim();
      if (!trimmed) {
        return NextResponse.json({ error: "text is required for edit" }, { status: 400 });
      }
      const { data: before } = await supabase
        .from("items")
        .select("text")
        .eq("id", item_id)
        .single();
      const { error } = await supabase
        .from("items")
        .update({ text: trimmed, review_state: "auto" })
        .eq("id", item_id);
      if (error) throw new Error(error.message);
      await makeSearchable(item_id);
      await supabase.from("audit_logs").insert({
        change_type: "eval_soft_negative",
        entity: item_id,
        old_value: { text: before?.text ?? null },
        new_value: { text: trimmed },
        triggered_by: "review_queue",
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "discard") {
      // FK order: escalation_logs → items
      await supabase.from("escalation_logs").delete().eq("item_id", item_id);
      const { error } = await supabase.from("items").delete().eq("id", item_id);
      if (error) throw new Error(error.message);
      await supabase.from("audit_logs").insert({
        change_type: "eval_negative_example",
        entity: item_id,
        driving_signal: "review_discard",
        triggered_by: "review_queue",
      });
      return NextResponse.json({ ok: true });
    }
  } catch (error: any) {
    console.error("Review action error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
