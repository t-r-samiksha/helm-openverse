"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, dateFnsLocalizer, Views, type View } from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { enUS } from "date-fns/locale";
import "react-big-calendar/lib/css/react-big-calendar.css";
import CalendarEventChip from "./CalendarEventChip";

export type CalendarEvent = {
  id: string;
  title: string;
  owner?: string | null;
  start: Date;
  end: Date;
  allDay?: boolean;
  kind: "deadline" | "room";
  status?: string;
  href: string;
};

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: () => startOfWeek(new Date(), { locale: enUS }),
  getDay,
  locales: { "en-US": enUS },
});

/** Blue is a meeting, red is late, amber is stuck. */
function eventStyle(e: CalendarEvent) {
  const late = e.kind === "deadline" && e.status !== "done" && e.start.getTime() < new Date().setHours(0, 0, 0, 0);
  const look = e.kind === "room" ? "is-room" : e.status === "done" ? "is-done" : late ? "is-late" : e.status === "blocked" || e.status === "at_risk" ? "is-stuck" : "is-task";
  return { className: look };
}

export default function CalendarGrid({ events }: { events: CalendarEvent[] }) {
  const router = useRouter();
  const [view, setView] = useState<View>(
    typeof window !== "undefined" && window.innerWidth < 768 ? Views.AGENDA : Views.MONTH
  );
  const [date, setDate] = useState<Date>(new Date());

  const { defaultDate } = useMemo(() => ({ defaultDate: new Date() }), []);

  return (
    <div className="rbc" style={{ height: "max(72vh, 34rem)" }}>
      <Calendar
        localizer={localizer}
        events={events}
        defaultDate={defaultDate}
        date={date}
        onNavigate={(d) => setDate(d)}
        view={view}
        onView={(v) => setView(v)}
        views={[Views.MONTH, Views.WEEK, Views.AGENDA]}
        startAccessor="start"
        endAccessor="end"
        popup
        formats={{ agendaHeaderFormat: ({ start, end }) => `${format(start, "d MMM")} to ${format(end, "d MMM")}`, agendaDateFormat: "EEE d MMM" }}
        messages={{ allDay: "", previous: "Back", agenda: "List", noEventsInRange: "Nothing in this period." }}
        components={{ event: CalendarEventChip }}
        eventPropGetter={eventStyle}
        onSelectEvent={(e) => router.push((e as CalendarEvent).href)}
        style={{ height: "100%" }}
      />
    </div>
  );
}
