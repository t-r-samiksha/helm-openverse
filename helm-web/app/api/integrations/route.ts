import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/db";
import { connect, isTaskTool, readForm, seal, ToolError, TOOLS, type Tool } from "@/lib/integrations";

const SHOWN = "id, tool, settings, health_status, last_sync_at, created_at"; // never the secret

/** GET /api/integrations : this workspace's connected tools. */
export async function GET() {
  const { data, error } = await supabase.from("integration_configs").select(SHOWN).not("secret", "is", null).order("created_at");
  if (error) {
    const old = /secret|settings|Could not find the table/.test(error.message);
    return NextResponse.json({ error: old ? "Run supabase/workspaces.sql in Supabase to turn on integrations." : error.message }, { status: old ? 503 : 500 });
  }
  return NextResponse.json({ integrations: data ?? [] });
}

/** POST /api/integrations { tool, secret, ... } : checks the login with the tool, then saves it. */
export async function POST(req: NextRequest) {
  try {
    const form = await req.json();
    const tool = form.tool as Tool;
    if (!TOOLS.includes(tool)) return NextResponse.json({ error: "Helm does not connect to that tool yet." }, { status: 400 });
    const { settings, secret } = readForm(tool, form);
    const checked = await connect(tool, settings, secret);

    const { error: gone } = await supabase.from("integration_configs").delete().eq("tool", tool);
    if (gone) throw new Error(gone.message);
    const { data, error } = await supabase
      .from("integration_configs")
      .insert({ tool, project_key: checked.project ?? checked.projectId ?? null, settings: checked, secret: seal(secret), health_status: "ok", last_sync_at: isTaskTool(tool) ? null : new Date().toISOString() })
      .select(SHOWN)
      .single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ integration: data }, { status: 201 });
  } catch (e) {
    if (e instanceof ToolError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("Connecting a tool failed:", e);
    return NextResponse.json({ error: "Could not save this connection. Please try again." }, { status: 500 });
  }
}
