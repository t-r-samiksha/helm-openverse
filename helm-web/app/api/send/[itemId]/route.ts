import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/db";
import { createTask, isTaskTool, open, ToolError } from "@/lib/integrations";

/** POST /api/send/[itemId] { tool } : creates the task in Jira, Asana or Linear, once. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ itemId: string }> }) {
  try {
    const { tool } = await req.json();
    const { itemId } = await params;
    if (!isTaskTool(tool)) return NextResponse.json({ error: "Tasks can go to Jira, Asana or Linear." }, { status: 400 });

    const [{ data: item }, { data: config }] = await Promise.all([
      supabase.from("items").select("id, type, text, owner, deadline_iso, source_quote, review_state, external_links, meetings(title)").eq("id", itemId).maybeSingle(),
      supabase.from("integration_configs").select("id, settings, secret").eq("tool", tool).maybeSingle(),
    ]);
    if (!item) return NextResponse.json({ error: "Task not found." }, { status: 404 });
    if (!config?.secret) return NextResponse.json({ error: `Connect ${tool} in Settings first.` }, { status: 400 });
    if (item.review_state !== "auto") return NextResponse.json({ error: "Review this task first. Helm only sends checked tasks." }, { status: 400 });
    const links = (item.external_links ?? {}) as Record<string, { key: string; url: string }>;
    if (links[tool]) return NextResponse.json({ sent: links[tool], already: true });

    const meeting = (item.meetings as unknown as { title: string } | null)?.title ?? null;
    const origin = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || req.nextUrl.origin).replace(/\/+$/, "");
    const sent = await createTask(tool, config.settings, open(config.secret), {
      text: item.text, owner: item.owner, due: item.deadline_iso?.slice(0, 10) ?? null, quote: item.source_quote, meeting, link: `${origin}/items/${item.id}`,
    });
    const { error } = await supabase.from("items").update({ external_links: { ...links, [tool]: sent } }).eq("id", item.id);
    if (error) console.error("Task sent but its link was not saved:", error.message);
    await supabase.from("integration_configs").update({ last_sync_at: new Date().toISOString() }).eq("id", config.id);
    return NextResponse.json({ sent });
  } catch (e) {
    if (e instanceof ToolError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("Sending a task failed:", e);
    return NextResponse.json({ error: "Could not send this task. Please try again." }, { status: 500 });
  }
}
