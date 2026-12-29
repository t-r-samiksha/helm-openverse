import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { google } from "@ai-sdk/google";
import { generationModel, stripReasoning } from "@/lib/model";
import { embed, generateText } from "ai";
import { searchItems, searchTranscriptChunks } from "@/lib/vector-store";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const embeddingModel = google.textEmbeddingModel("gemini-embedding-001");

const BRIEF_SYSTEM_PROMPT =
  "You are Helm's briefing assistant. Synthesize a comprehensive project brief from the " +
  "meeting history provided. Include: 1) Project Goal, 2) Current Progress, 3) Completed Work, " +
  "4) Pending Work, 5) Team Responsibilities, 6) Key Decisions Made. Cite meetings with " +
  "[Meeting Title]. Each task shows its status today: trust that over anything said in a meeting, " +
  "and never call a finished task pending. Decisions marked REPLACED no longer apply. " +
  "Format with clear headings and short bullet points, no tables. This brief is for a new team member joining the project.";

// GET /api/projects/[id]/brief — return the most recent cached brief
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { data } = await supabase
      .from("project_briefs")
      .select("id, brief_text, generated_at, sources_count")
      .eq("project_id", (await params).id)
      .order("generated_at", { ascending: false })
      .limit(1)
      .single();

    if (!data) return NextResponse.json({ brief: null });

    return NextResponse.json({
      brief: data.brief_text,
      generated_at: data.generated_at,
      sources_count: data.sources_count,
    });
  } catch {
    return NextResponse.json({ brief: null });
  }
}

// POST /api/projects/[id]/brief — generate a fresh brief and cache it
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const projectId = (await params).id;

    // Embed a broad query to pull representative project content
    const { embedding } = await embed({
      model: embeddingModel,
      value:
        "project overview summary decisions action items goals progress team responsibilities",
    });

    // Scoped to this project; quarantined items excluded (live review_state).
    const [itemResults, chunkResults] = await Promise.all([
      searchItems(embedding, { topK: 20, projectId }),
      searchTranscriptChunks(embedding, { topK: 10, projectId }),
    ]);

    const sourcesCount = itemResults.length + chunkResults.length;

    if (sourcesCount === 0) {
      return NextResponse.json(
        { error: "No meeting data found for this project yet." },
        { status: 404 }
      );
    }

    // Search results hold what was said. The status today comes from the table.
    const { data: live, error: liveError } = await supabase
      .from("items")
      .select("id, status, supersedes_id")
      .eq("project_id", projectId);
    if (liveError) throw new Error(liveError.message);
    const status = new Map((live ?? []).map((i) => [i.id, i.status]));
    const replaced = new Set((live ?? []).map((i) => i.supersedes_id).filter(Boolean));

    // Build context string for the LLM
    const contextLines: string[] = [];
    for (const r of itemResults) {
      contextLines.push(
        `[${r.meeting_title || "Meeting"}] [${r.type || "item"}] ${r.text}` +
          (r.owner ? ` (owner: ${r.owner})` : "") +
          (r.type === "action_item" ? ` (status today: ${status.get(r.item_id) ?? "unknown"})` : "") +
          (replaced.has(r.item_id) ? " (REPLACED by a later decision)" : "")
      );
    }
    for (const r of chunkResults) {
      contextLines.push(`[${r.meeting_title || "Transcript"}] ${r.chunk_text || ""}`);
    }

    const { text: briefRaw } = await generateText({
      model: generationModel,
      system: BRIEF_SYSTEM_PROMPT,
      prompt: `Project context (${sourcesCount} sources):\n\n${contextLines.join("\n")}`,
    });
    const brief = stripReasoning(briefRaw);

    const generatedAt = new Date().toISOString();

    // Cache in Supabase — project_briefs table:
    //   id uuid pk, project_id uuid, brief_text text, generated_at timestamptz, sources_count int
    await supabase.from("project_briefs").insert({
      project_id: projectId,
      brief_text: brief.trim(),
      generated_at: generatedAt,
      sources_count: sourcesCount,
    });

    return NextResponse.json({
      brief: brief.trim(),
      generated_at: generatedAt,
      sources_count: sourcesCount,
    });
  } catch (error: any) {
    console.error("Brief generation error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
