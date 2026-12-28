import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth";
import { visibleChannelIds } from "@/lib/channel-access";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// GET /api/channels?project_id= — list all channels for a project
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.denied) return auth.denied;
  try {
    const projectId = req.nextUrl.searchParams.get("project_id");
    if (!projectId) {
      return NextResponse.json({ error: "project_id is required" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("channels")
      .select("id, name, is_dm, created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true });

    if (error) {
      if (error.message.includes("Could not find the table")) {
        return NextResponse.json({ channels: [] });
      }
      throw new Error(error.message);
    }
    const visible = await visibleChannelIds(supabase, auth.user.id);
    return NextResponse.json({ channels: (data || []).filter((c) => visible.has(c.id)) });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST /api/channels — create a channel
// Body: { project_id, name, is_dm?: false, member_ids?: string[] }
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.denied) return auth.denied;
  try {
    const { project_id, name, member_ids: picked = [] } = await req.json();
    // DMs are only created through /api/dms. A private channel always includes its creator.
    const is_dm = false;
    const member_ids: string[] = picked.length ? [...new Set<string>([auth.user.id, ...picked])] : [];

    if (!project_id || !name) {
      return NextResponse.json(
        { error: "project_id and name are required" },
        { status: 400 }
      );
    }

    const { data: channel, error } = await supabase
      .from("channels")
      .insert({ project_id, name, is_dm })
      .select()
      .single();

    if (error) throw new Error(error.message);

    // Add initial members if provided
    if (member_ids.length > 0) {
      await supabase.from("channel_members").insert(
        member_ids.map((user_id: string) => ({ channel_id: channel.id, user_id }))
      );
    }

    return NextResponse.json({ channel }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
