"use client";
import { apiFetch } from "@/app/lib/apiFetch";

import { useManagerGuard } from "../lib/useRole";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileAudio, FileText, Upload, Video } from "lucide-react";
import { btn, field, isoToday, Page, Problem } from "../components/ui";

type Mode = "text" | "audio";
type TranscribeStep = "idle" | "uploading" | "transcribing" | "done";

const ACCEPTED = ".mp3,.wav,.m4a,.webm";
// The live site refuses anything over 4.5 MB before our code even sees it.
const MAX_MB = 4.4;

const SAMPLE = {
  title: "Volunteer meeting",
  transcript: `[00:02] Priya: Okay everyone, volunteers. How many do we have?
[00:07] Ananya: Twenty two signed up. We need thirty.
[00:12] Rahul: Main do din mein baaki eight volunteers dhoond lunga.
[00:18] Priya: Good. And who is making the duty chart?
[00:23] Ananya: I'll make the duty chart by Friday, once Rahul has all the names.
[00:30] Rahul: T-shirts ka kya? Volunteers ke liye alag color?
[00:35] Priya: Yes, blue T-shirts for volunteers. Final.
[00:40] Ananya: Should we give them certificates?
[00:44] Priya: Maybe. Let's talk about that later.
[00:49] Priya: I'll ask the canteen about lunch for thirty people by Monday.`,
};

export default function UploadPage() {
  useManagerGuard();
  const router = useRouter();

  // Shared
  const [mode, setMode] = useState<Mode>("text");
  const [title, setTitle] = useState("");
  const [meetingDate, setMeetingDate] = useState("");
  const [transcript, setTranscript] = useState("");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  // Audio-mode state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [transcribeStep, setTranscribeStep] = useState<TranscribeStep>("idle");
  const [transcribeError, setTranscribeError] = useState("");
  const [noSpeakers, setNoSpeakers] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const startTimeRef = useRef<number>(0);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!processing) { setElapsed(0); return; }
    startTimeRef.current = Date.now();
    const id = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [processing]);

  // Mode switch
  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setTranscribeError("");
    if (next === "text") {
      setAudioFile(null);
      setTranscribeStep("idle");
    }
  }

  // Audio file selection
  function acceptFile(f: File | null) {
    setTranscribeError("");
    setTranscribeStep("idle");
    if (!f) {
      setAudioFile(null);
      return;
    }
    if (f.size > MAX_MB * 1024 * 1024) {
      setTranscribeError(`This file is ${(f.size / 1024 / 1024).toFixed(1)} MB. Please keep it under ${MAX_MB} MB, which is about 25 minutes of voice saved as a small MP3 or M4A.`);
      setAudioFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setAudioFile(f);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    acceptFile(e.target.files?.[0] ?? null);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (transcribeStep === "uploading" || transcribeStep === "transcribing") return;
    acceptFile(e.dataTransfer.files?.[0] ?? null);
  }

  // Transcription
  async function handleTranscribe() {
    if (!audioFile) return;
    setTranscribeError("");
    setTranscribeStep("uploading");

    const form = new FormData();
    form.append("file", audioFile);

    try {
      setTranscribeStep("transcribing");
      const res = await apiFetch("/api/transcribe", { method: "POST", body: form });
      const data = await res.json().catch(() => ({
        error: "Helm could not read this recording in time. Please try a shorter one.",
      }));

      if (!res.ok) {
        setTranscribeError(data.error || "Could not read the recording. Please try again.");
        setTranscribeStep("idle");
        return;
      }

      setTranscript(data.transcript || "");
      setNoSpeakers(!!data.transcript && data.speakers === false);
      setTranscribeStep("done");
      setMode("text"); // show the transcript in the textarea
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : "Could not read the recording. Please try again.");
      setTranscribeStep("idle");
    }
  }

  // Pipeline submission
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !transcript.trim()) return;

    setProcessing(true);
    setError("");

    try {
      const res = await apiFetch("/api/pipeline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, transcript, meeting_date: meetingDate || undefined }),
      });

      const data = await res.json().catch(() => ({
        error: "This took too long. Please try again, or add a shorter meeting.",
      }));

      if (!res.ok) {
        setError(data.error || "Could not read the meeting. Please try again.");
        setProcessing(false);
        return;
      }

      router.push(`/meetings/${data.meeting_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read the meeting. Please try again.");
      setProcessing(false);
    }
  }

  const transcribeBusy = transcribeStep === "uploading" || transcribeStep === "transcribing";
  const transcribeDone = transcribeStep === "done";

  const tab = (on: boolean) => `inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${on ? "bg-page text-ink shadow-sm" : "text-soft hover:text-ink"}`;

  if (processing) return <Reading title={title} seconds={elapsed} />;

  return (
    <Page title="Add a meeting" intro="Give Helm the conversation. It writes the tasks and decisions, and checks each one against what was said."
      actions={<Link href="/rooms/new" className={btn.second}><Video size={17} aria-hidden />Meet now instead</Link>}>
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid gap-5 sm:grid-cols-[1fr_14rem]">
          <label className="block text-sm font-medium text-ink">Name of the meeting
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Sponsor meeting" className={`${field} mt-1.5 text-base`} />
          </label>
          <label className="block text-sm font-medium text-ink">When was it?
            <input type="date" max={isoToday()} value={meetingDate} onChange={(e) => setMeetingDate(e.target.value)} className={`${field} mt-1.5 text-base`} />
            <span className="mt-1 block font-normal text-soft">Leave empty for today.</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-full bg-panel p-1" role="group" aria-label="How to add it">
            <button type="button" aria-pressed={mode === "text"} onClick={() => switchMode("text")} className={tab(mode === "text")}><FileText size={17} aria-hidden />Paste the text</button>
            <button type="button" aria-pressed={mode === "audio"} onClick={() => switchMode("audio")} className={tab(mode === "audio")}><FileAudio size={17} aria-hidden />Upload a recording</button>
          </div>
          {mode === "text" && !transcript && <button type="button" onClick={() => { setTitle(SAMPLE.title); setTranscript(SAMPLE.transcript); }} className="text-sm font-semibold text-brand hover:underline">No meeting handy? Use a sample</button>}
        </div>

        {mode === "audio" ? (
          <div className="space-y-4">
            <label onDragOver={(e) => { e.preventDefault(); if (!transcribeBusy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={handleDrop}
              className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-dashed px-6 py-14 text-center focus-within:border-brand ${dragging || audioFile ? "border-brand bg-brand-tint" : "border-line-2 hover:border-brand"} ${transcribeBusy ? "pointer-events-none opacity-60" : ""}`}>
              <input ref={fileInputRef} type="file" accept={ACCEPTED} className="sr-only" onChange={handleFileChange} disabled={transcribeBusy} />
              <Upload size={26} className="mb-2 text-brand" aria-hidden />
              <span className="text-lg font-semibold text-ink">{audioFile ? audioFile.name : "Drop a recording here, or choose a file"}</span>
              <span className="text-sm text-soft">{audioFile ? `${(audioFile.size / 1024 / 1024).toFixed(1)} MB. Choose again to change it.` : `MP3, WAV, M4A or WebM, up to ${MAX_MB} MB`}</span>
            </label>
            {transcribeError && <Problem>{transcribeError}</Problem>}
            <button type="button" onClick={handleTranscribe} disabled={!audioFile || transcribeBusy} className={btn.primary}>{transcribeBusy ? "Listening to the recording..." : "Turn it into text"}</button>
          </div>
        ) : (
          <div>
            {transcribeDone && <p role="status" className="mb-3 rounded-xl bg-ok-tint px-4 py-3 text-sm text-ok">Here is what Helm heard. Fix anything that looks wrong, then continue.</p>}
            {noSpeakers && <p role="status" className="mb-3 rounded-xl bg-warn-tint px-4 py-3 text-sm text-warn">Helm could not tell who was speaking. Add names before each line, like &quot;[00:10] Arun: I will book the hall&quot;, or tasks may have no owner.</p>}
            <textarea aria-label="What was said" value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={13} className={`${field} resize-y rounded-2xl px-5 py-4 text-base leading-relaxed`}
              placeholder={"[00:12] Rahul: I'll confirm the sound vendor by Friday.\n[00:18] Ananya: Then I'll finish the stage plan."} />
            <p className="mt-2 text-sm text-soft">Any language mix is fine. Phone numbers, emails and card numbers are hidden before any AI reads it.</p>
            <button disabled={!title.trim() || !transcript.trim()} className={`${btn.primary} mt-5 px-6 py-3 text-base`}>Find the tasks and decisions</button>
          </div>
        )}
        {error && <Problem>{error}</Problem>}
      </form>
    </Page>
  );
}

const STEPS = [
  ["Reading the conversation", "Who promised what, by when, and what was agreed."],
  ["Checking every line", "A second AI compares each task with what was said."],
  ["Joining the dots", "Which tasks wait for others, and which decisions changed."],
];
/** Shown while the server works. It lists what happens, without pretending to know how far along it is. */
function Reading({ title, seconds }: { title: string; seconds: number }) {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col justify-center px-6 py-12" role="status">
      <span className="said self-start text-lg font-semibold">{title}</span>
      <h1 className="mt-4 text-3xl font-semibold text-ink">Helm is reading your meeting</h1>
      <div className="mt-6 h-2 overflow-hidden rounded-full bg-fill"><div className="reading h-full w-1/3 rounded-full bg-brand" /></div>
      <ol className="mt-8 space-y-5">
        {STEPS.map(([a, b]) => <li key={a}><p className="font-semibold text-ink">{a}</p><p className="text-soft">{b}</p></li>)}
      </ol>
      <p className="mt-8 text-sm text-soft">{seconds} seconds so far. Please keep this page open{seconds >= 45 ? ". Long meetings take a little more time." : "."}</p>
    </div>
  );
}
