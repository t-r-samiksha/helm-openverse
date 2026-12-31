import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { checkRateLimit } from "@/lib/security";

// GET /api/auth/invite?code= : the team's name, so people see what they are joining.
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code")?.trim().toLowerCase() ?? "";
  if (!/^[a-z0-9]{8,20}$/.test(code)) return NextResponse.json({ name: null });
  if (!checkRateLimit("invite:all", 120)) return NextResponse.json({ name: null }, { status: 429 });
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data } = await db.from("projects").select("name").eq("invite_code", code).eq("is_demo", false).maybeSingle();
  return NextResponse.json({ name: data?.name ?? null });
}
