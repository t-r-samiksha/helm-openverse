import { Video } from "lucide-react";
import type { EventProps } from "react-big-calendar";
import { Avatar } from "../ui";
import type { CalendarEvent } from "./CalendarGrid";

/** A deadline shows whose it is. A planned meeting shows a camera. */
export default function CalendarEventChip({ event }: EventProps<CalendarEvent>) {
  return (
    <span className="flex min-w-0 items-center gap-1.5" title={event.title}>
      {event.kind === "room" ? <Video size={15} className="shrink-0" aria-hidden /> : <Avatar name={event.owner ?? null} size={18} />}
      <span className={`truncate ${event.status === "done" ? "line-through" : ""}`}>{event.title}</span>
    </span>
  );
}
