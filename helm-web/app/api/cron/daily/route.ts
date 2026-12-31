import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/db";
import { CHAT_TOOLS } from "@/lib/integrations";

export const maxDuration = 60;

/**
 * GET /api/cron/daily : Vercel runs this every morning (see vercel.json).
 * Checks deadlines, posts reminders, and on Mondays writes the weekly report
 * for each workspace that connected a team chat.
 */
export async function GET(req: NextRequest) {
  const run = async (path: string, body: object = {}) => {
    const res = await fetch(`${req.nextUrl.origin}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: req.headers.get("authorization") ?? "" },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (!res?.ok) console.error(`Daily job ${path} failed:`, res?.status ?? "no answer");
    return !!res?.ok;
  };
  const risks = await run("/api/risk-scan");
  const reminders = await run("/api/reminders/trigger");
  let reports = 0;
  const monday = new Date().toLocaleDateString("en-US", { weekday: "short", timeZone: "Asia/Kolkata" }) === "Mon";
  if (monday) {
    const { data } = await supabase.from("integration_configs").select("workspace_id").in("tool", [...CHAT_TOOLS]).not("secret", "is", null);
    const teams = [...new Set((data ?? []).map((c) => c.workspace_id as string))].slice(0, 20);
    reports = (await Promise.all(teams.map((project_id) => run("/api/workflows/weekly-report", { project_id })))).filter(Boolean).length;
  }
  return NextResponse.json({ risks, reminders, reports }, { status: risks && reminders ? 200 : 500 });
}
