"use client";

import { btn } from "../ui";

/** Above the call: its name, whether it is being recorded, and the way out. */
export default function RoomControls({ title, recording, onEnd, isHost = false }: {
  title: string; recording: boolean; onEnd: () => void; isHost?: boolean;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-ink">{title}</h1>
        <p className="mt-0.5 flex items-center gap-2 text-sm text-soft">
          <span className={`size-2.5 rounded-full ${recording ? "animate-pulse bg-bad" : "bg-line-2"}`} aria-hidden />
          {recording ? "Recording" : "Not recording"}{isHost && ", and you are the host"}
        </p>
      </div>
      <button onClick={onEnd} className={`${btn.primary} !bg-bad hover:!bg-bad-deep`}>{isHost ? "End the meeting" : "Leave"}</button>
    </div>
  );
}
