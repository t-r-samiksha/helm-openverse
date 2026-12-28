import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { mastra } from "@/lib/mastra";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const MAX_DRAFTS_PER_SCAN = 3;
const QUIET_DAYS = 3;

// Draft a nudge for the most urgent stuck tasks. Drafts only: a lead approves
// each one before anything is sent. A task is left alone for a few days after
// any nudge, including one the lead rejected, so nobody gets nagged.
async function draftFollowups(origin: string, authorization: string): Promise<string[]> {
  try {
    const since = new Date(Date.now() - QUIET_DAYS * 86_400_000).toISOString();
    const [{ data: stuck }, { data: logs, error }] = await Promise.all([
      supabase
        .from("items")
        .select("id")
        .eq("type", "action_item")
        .eq("review_state", "auto")
        .eq("status", "at_risk")
        .order("deadline_iso", { ascending: true })
        .limit(20),
      supabase.from("escalation_logs").select("item_id, status, created_at"),
    ]);
    if (error) throw new Error(error.message);
    const quiet = new Set(
      (logs ?? []).filter((l) => l.status === "pending" || l.created_at >= since).map((l) => l.item_id)
    );
    const targets = (stuck ?? []).filter((i) => !quiet.has(i.id)).slice(0, MAX_DRAFTS_PER_SCAN);
    const done = await Promise.all(
      targets.map(async ({ id }) => {
        const res = await fetch(`${origin}/api/followup/draft`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: authorization },
          body: JSON.stringify({ item_id: id, tier: 1 }),
        });
        return res.ok ? id : null;
      })
    );
    return done.filter((id): id is string => !!id);
  } catch (e) {
    console.error("Drafting follow-ups after the risk scan failed:", e);
    return [];
  }
}

// Executes the real Mastra riskMonitorWorkflow (createWorkflow/createStep) rather
// than inline logic. The workflow adds the silence+deadline rule.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const run = await mastra.getWorkflow("riskMonitorWorkflow").createRun();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = (await run.start({ inputData: { simulate_date: body.simulate_date } })) as any;

    if (result.status === "success") {
      const drafted = await draftFollowups(
        req.nextUrl.origin,
        req.headers.get("authorization") ?? ""
      );
      return NextResponse.json({ ...result.result, drafted, auto_followup_item: drafted[0] ?? null });
    }
    return NextResponse.json(
      { error: "Risk monitor workflow did not complete", status: result.status },
      { status: 500 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error("Risk scan error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
