import { NextRequest, NextResponse } from "next/server";
import { WORKSPACE_HEADER } from "@/lib/db";
import { mastra } from "@/lib/mastra";

// Home asks for these on every visit, and they change slowly.
const KEEP_MS = 10 * 60_000;
const recent = new Map<string, { signals: unknown[]; until: number }>();

// Executes the real Mastra strategicInsightWorkflow (5 engines = 5 steps)
// instead of running the engines inline.
export async function GET(req: NextRequest) {
  try {
    const project_id = req.nextUrl.searchParams.get("project_id");
    if (!project_id) {
      return NextResponse.json({ error: "project_id is required" }, { status: 400 });
    }

    const workspace = req.headers.get(WORKSPACE_HEADER) ?? project_id;
    const saved = recent.get(workspace);
    if (saved && saved.until > Date.now()) return NextResponse.json({ signals: saved.signals });

    const run = await mastra.getWorkflow("strategicInsightWorkflow").createRun();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = (await run.start({ inputData: { project_id } })) as any;

    if (result.status === "success") {
      const signals = result.result.signals ?? [];
      if (recent.size > 200) recent.clear();
      recent.set(workspace, { signals, until: Date.now() + KEEP_MS });
      return NextResponse.json({ signals });
    }
    return NextResponse.json({ signals: [], status: result.status });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error("Insights error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
