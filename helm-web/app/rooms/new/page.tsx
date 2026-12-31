"use client";
import { apiFetch } from "@/app/lib/apiFetch";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Video } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { btn, field, Page, Problem } from "../../components/ui";
import { PROJECT_ID } from "../../lib/project";

// Fallback name used only if the rooms API is unreachable — the room still
// works via public Jitsi even without a persisted `rooms` row in that case.
function slugRoom(title: string) {
  const base = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "meeting";
  return `helm-${base}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function NewRoomPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [later, setLater] = useState(false);

  async function create(startNow: boolean) {
    if (!title.trim()) return;
    setCreating(true);

    // Join whatever name the server saved, so the room and its record always match.
    let roomName = slugRoom(title);
    try {
      // Whoever starts the meeting is its host.
      const { data: { user } } = await supabase.auth.getUser();
      const res = await apiFetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: PROJECT_ID,
          scheduled_time: startNow ? null : new Date(scheduledTime).toISOString(),
          status: startNow ? "live" : "scheduled",
          created_by: user?.id ?? null,
          title: title.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.jitsi_room_name) roomName = data.jitsi_room_name;
      } else if (!startNow) throw new Error();
    } catch {
      // Starting now still works without a saved record. Scheduling does not.
      if (!startNow) {
        setCreating(false);
        return setError("Could not schedule the meeting. Please try again.");
      }
    }

    // Remember on this device who the host is.
    try {
      localStorage.setItem(`helm_host_${roomName}`, "1");
    } catch {
      /* localStorage unavailable */
    }

    if (startNow) {
      router.push(`/rooms/${roomName}`);
    } else {
      router.push("/calendar");
    }
  }

  return (
    <Page title="Meet now" intro="Talk in the browser. When you end the meeting, Helm writes the notes for you." back={{ href: "/meetings", label: "Meetings" }}>
      <form className="max-w-lg space-y-5" onSubmit={(e) => { e.preventDefault(); create(!later); }}>
        <label className="block text-sm font-medium text-ink">Name of the meeting
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Sponsor meeting" className={`${field} mt-1.5 text-base`} />
        </label>
        <label className="flex items-center gap-2.5 text-ink"><input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} className="size-4.5 accent-brand" />Plan it for later</label>
        {later && <label className="block text-sm font-medium text-ink">Day and time<input type="datetime-local" value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} className={`${field} mt-1.5 text-base`} /></label>}
        {error && <Problem>{error}</Problem>}
        <button disabled={creating || !title.trim() || (later && !scheduledTime)} className={`${btn.primary} px-6 py-3 text-base`}>{!later && <Video size={18} aria-hidden />}{creating ? "One moment..." : later ? "Put it on the calendar" : "Start the meeting"}</button>
        <p className="text-sm text-soft">Your browser will ask to use the microphone. Tell everyone that the meeting is recorded.</p>
      </form>
    </Page>
  );
}
