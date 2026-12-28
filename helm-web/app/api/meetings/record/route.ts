import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  applySpeakerTimeline,
  addSpeakerLabels,
  unlabeledTranscript,
  whisperSegments,
} from "@/lib/diarize";
import { ingestTranscript, type IngestResult } from "@/lib/pipeline";
import { sanitizeInput } from "@/lib/security";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const MAX_BYTES = 25 * 1024 * 1024;
const DEFAULT_PROJECT = "a1b2c3d4-0000-0000-0000-000000000001";

// Transcription + extraction can take a while — give the function room.
export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/meetings/record — the reliable live-recording save path.
 * multipart: { file (audio), title?, project_id? }.
 *
 * Order matters: we transcribe, then ALWAYS create the meeting row with the
 * transcript (deterministic — this is what was previously buried inside the
 * agent pipeline and could silently no-op). Item extraction runs afterwards as
 * best-effort and never blocks the save.
 */
export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    const title = String(form.get("title") || "Live meeting");
    const project_id = String(form.get("project_id") || DEFAULT_PROJECT);

    // Optional live Jitsi dominantSpeakerChanged timeline → deterministic speaker
    // labels with NO LLM/quota (vs Gemini diarization, which 429s on free tier).
    let speakerTimeline: Array<{ atMs: number; name: string }> | undefined;
    const timelineRaw = form.get("speakerTimeline");
    if (typeof timelineRaw === "string") {
      try {
        const parsed = JSON.parse(timelineRaw);
        if (Array.isArray(parsed)) {
          speakerTimeline = parsed.filter(
            (e) => e && typeof e.atMs === "number" && typeof e.name === "string"
          );
        }
      } catch {
        /* ignore malformed timeline — falls back to voice-based labeling below */
      }
    }

    // Room roster, used as a closed candidate list for the Gemini voice-based
    // fallback below (only needed when Jitsi's own speaker timeline is empty —
    // e.g. a single-participant room, where dominantSpeakerChanged may never fire).
    let knownParticipants: string[] | undefined;
    const participantsRaw = form.get("participants");
    if (typeof participantsRaw === "string") {
      try {
        const parsed = JSON.parse(participantsRaw);
        if (Array.isArray(parsed)) knownParticipants = parsed.filter((p) => typeof p === "string");
      } catch {
        /* ignore malformed roster */
      }
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No audio file provided" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Recording exceeds Groq's 25 MB limit" }, { status: 413 });
    }

    // ── 1. Transcribe (best-effort — a failure still saves an empty-transcript meeting) ──
    let transcript = "";
    const apiKey = process.env.GROQ_API_KEY;
    if (apiKey) {
      try {
        const groqForm = new FormData();
        groqForm.append("file", file, file.name || "meeting.webm");
        groqForm.append("model", "whisper-large-v3");
        groqForm.append("response_format", "verbose_json");
        groqForm.append("timestamp_granularities[]", "segment");
        const groqRes = await fetch(GROQ_URL, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}` },
          body: groqForm,
        });
        if (groqRes.ok) {
          const result = await groqRes.json();
          if (Array.isArray(result.segments) && result.segments.length) {
            // Drops silence/noise segments Whisper invents text for.
            const segs = whisperSegments(result);
            // Gemini listens to the audio per-segment, so it catches quick
            // back-and-forth exchanges that Jitsi's own dominantSpeakerChanged
            // timeline can miss (that event only fires on a *change*, so a
            // sparse/stale timeline silently mislabels everything after the
            // last detected switch to whoever it last saw — tried this first
            // and it attributed several minutes of a second speaker's lines to
            // the first). Try Gemini first; only fall back to the timeline
            // (deterministic, no quota) or plain unlabeled text if it fails.
            const audioBuffer = await file.arrayBuffer();
            try {
              transcript = await addSpeakerLabels(audioBuffer, file.type, segs, knownParticipants);
            } catch (err) {
              console.error("Gemini speaker labeling failed:", err);
              if (speakerTimeline && speakerTimeline.length > 0) {
                transcript = applySpeakerTimeline(segs, speakerTimeline);
              } else {
                transcript = unlabeledTranscript(segs);
              }
            }
          } else {
            transcript = result.text ?? "";
          }
        } else {
          console.error("Groq transcription failed:", groqRes.status, await groqRes.text().catch(() => ""));
        }
      } catch (e) {
        console.error("Groq transcription error:", e);
      }
    } else {
      console.error("GROQ_API_KEY not configured — saving meeting without transcript.");
    }

    // ── 2. ALWAYS create the meeting with whatever transcript we have ──────────
    const { data: meeting, error: meetErr } = await supabase
      .from("meetings")
      .insert({
        project_id,
        title,
        source_type: "live",
        date: new Date().toISOString(),
        transcript_text: transcript,
      })
      .select("id")
      .single();
    if (meetErr) throw new Error(`Failed to save meeting: ${meetErr.message}`);

    // ── 3. Same pipeline as uploads: attack check, verification, privacy,
    // dependencies, contradictions. The meeting is already saved, so a failure
    // here is reported to the caller rather than losing the recording.
    let result: IngestResult | null = null;
    let extraction_error: string | null = null;
    if (transcript.trim()) {
      try {
        result = await ingestTranscript({
          transcript: sanitizeInput(transcript),
          title,
          projectId: project_id,
          meetingId: meeting.id,
        });
      } catch (e) {
        console.error("Extraction failed (meeting + transcript still saved):", e);
        extraction_error = e instanceof Error ? e.message.slice(0, 300) : "extraction failed";
      }
    }

    return NextResponse.json({
      meeting_id: meeting.id,
      transcript_length: transcript.length,
      items_extracted: result?.items_count ?? 0,
      chunks_stored: result?.chunks_stored ?? 0,
      contradictions_found: result?.contradictions_found ?? 0,
      dependencies_resolved: result?.dependencies_resolved ?? 0,
      ...(result?.warnings.length ? { warnings: result.warnings } : {}),
      saved: true,
      ...(extraction_error ? { extraction_error } : {}),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error("Meeting record save error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
