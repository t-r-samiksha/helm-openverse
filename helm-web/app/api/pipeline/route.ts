import { demoLimit } from "@/lib/demo";
import { NextRequest, NextResponse } from "next/server";
import { addSpeakerLabels, applySpeakerTimeline, unlabeledTranscript, whisperSegments } from "@/lib/diarize";
import { InjectionError, ingestTranscript } from "@/lib/pipeline";
import { withLLMTrace } from "@/lib/observability";
import { checkRateLimit, sanitizeInput } from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 300;

// ---------------------------------------------------------------------------
// Audio transcription via Groq Whisper (verbose_json for timestamps)
// ---------------------------------------------------------------------------
async function transcribeAudio(
  file: File,
  participantNames?: string[],
  speakerTimeline?: Array<{ atMs: number; name: string }>
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured");

  const form = new FormData();
  form.append("file", file);
  form.append("model", "whisper-large-v3");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "segment");

  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });

  if (!res.ok) {
    const msg = await res.text().catch(() => "");
    throw new Error(`Groq transcription error ${res.status}: ${msg}`);
  }

  const data = await res.json();

  // Format segments as [MM:SS] text lines for downstream chunking. Whisper
  // gives no speaker identity. If the room captured a live Jitsi
  // dominantSpeakerChanged timeline, use that for a free, deterministic
  // lookup — otherwise fall back to asking Gemini to guess from the audio
  // (falls back further to unlabeled lines if that call fails too).
  if (data.segments && Array.isArray(data.segments) && data.segments.length > 0) {
    // Drops silence/noise segments Whisper invents text for.
    const segments = whisperSegments(data);
    if (speakerTimeline && speakerTimeline.length > 0) {
      return applySpeakerTimeline(segments, speakerTimeline);
    }
    const audioBuffer = await file.arrayBuffer();
    try {
      return await addSpeakerLabels(audioBuffer, file.type, segments, participantNames);
    } catch (err) {
      console.error("Speaker labelling failed, using unlabelled lines:", err);
      return unlabeledTranscript(segments);
    }
  }

  return data.text ?? "";
}

export async function POST(req: NextRequest) {
  try {
    const full = await demoLimit(req);
    if (full) return full;
    // Rate limit: max 10 pipeline runs per minute per client (this is the most
    // expensive endpoint). Non-restructuring guard at the very top.
    const clientIp = req.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(`pipeline:${clientIp}`, 10, 60_000)) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Max 10 pipeline runs per minute." },
        { status: 429 }
      );
    }

    let transcript: string;
    let title: string;
    let meetingDate: string | undefined;
    let projectId: string | undefined;

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      // Audio file upload path
      const formData = await req.formData();
      const file = formData.get("file");
      title = String(formData.get("title") || formData.get("meeting_title") || "Untitled Meeting");
      meetingDate = String(formData.get("meeting_date") || "") || undefined;
      projectId = String(formData.get("project_id") || "") || undefined;

      if (!(file instanceof File)) {
        return NextResponse.json({ error: "No audio file provided" }, { status: 400 });
      }
      if (file.size > 25 * 1024 * 1024) {
        return NextResponse.json({ error: "File exceeds Groq's 25 MB limit" }, { status: 413 });
      }

      // Optional roster of display names seen in the Jitsi room, passed by
      // /rooms/[id] so diarization matches voices to real names instead of
      // guessing them from what's said in the audio.
      let participantNames: string[] | undefined;
      const participantsRaw = formData.get("participants");
      if (typeof participantsRaw === "string") {
        try {
          const parsed = JSON.parse(participantsRaw);
          if (Array.isArray(parsed)) participantNames = parsed.filter((n) => typeof n === "string");
        } catch {
          /* ignore malformed roster — diarization falls back to voice-only guessing */
        }
      }

      // Optional live Jitsi dominantSpeakerChanged timeline, timestamped on
      // the recording's own clock — lets diarization label segments by direct
      // lookup instead of a Gemini guess (and costs zero model calls).
      let speakerTimeline: Array<{ atMs: number; name: string }> | undefined;
      const timelineRaw = formData.get("speakerTimeline");
      if (typeof timelineRaw === "string") {
        try {
          const parsed = JSON.parse(timelineRaw);
          if (Array.isArray(parsed)) {
            speakerTimeline = parsed.filter(
              (e) => e && typeof e.atMs === "number" && typeof e.name === "string"
            );
          }
        } catch {
          /* ignore malformed timeline — diarization falls back to Gemini/voice guessing */
        }
      }

      transcript = await withLLMTrace(
        { model: "whisper-large-v3", endpoint: "/api/pipeline", label: "pipeline-transcription" },
        () => transcribeAudio(file, participantNames, speakerTimeline)
      );
    } else {
      // JSON text-paste path
      const body = await req.json();
      transcript = body.transcript;
      title = body.title;
      meetingDate = body.meeting_date || undefined;
    }

    if (!transcript || !title) {
      return NextResponse.json(
        { error: "transcript and title required" },
        { status: 400 }
      );
    }

    if (meetingDate && Number.isNaN(Date.parse(meetingDate))) {
      return NextResponse.json({ error: "meeting_date is not a valid date" }, { status: 400 });
    }

    // XSS-sanitize + length-cap the transcript before it reaches any LLM.
    // Reassigns the same variable so every downstream call uses the sanitized
    // value without renaming (no control-flow change).
    transcript = sanitizeInput(transcript);

    const result = await ingestTranscript({ transcript, title, meetingDate, projectId });
    return NextResponse.json({ success: true, ...result });
  } catch (error: unknown) {
    if (error instanceof InjectionError) {
      return NextResponse.json(
        { error: error.message, halted: true, confidence: error.confidence },
        { status: 400 }
      );
    }
    console.error("Pipeline error:", error);
    const message = error instanceof Error ? error.message : "Pipeline failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
