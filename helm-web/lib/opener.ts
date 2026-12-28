/**
 * "Next meeting opener": what the team promised last time and what happened to
 * it. Pure bookkeeping over saved items, so there is nothing for an AI to get wrong.
 */
export type OpenerItem = {
  id: string; text: string; type: string; owner: string | null; status: string; review_state: string;
  deadline_iso: string | null; depends_on: string[] | null; meeting_id: string; project_id: string | null;
};
export type OpenerMeeting = { id: string; title: string; date: string; project_id: string | null };
export type Clash = { item_a_id: string; item_b_id: string; description?: string | null };
export type Line = { id: string; text: string; owner: string | null; note: string | null };
export type Opener = {
  meeting: OpenerMeeting;
  overdue: Line[]; blocked: Line[]; open: Line[]; done: Line[];
  changed: { id: string; text: string }[];
  toReview: number;
};

const DAY = 86_400_000;
const day = (iso: string) => Date.parse(iso.slice(0, 10));
export const shortDate = (iso: string) =>
  new Date(day(iso)).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** today: YYYY-MM-DD in the team's time zone. */
export function buildOpener(items: OpenerItem[], meetings: OpenerMeeting[], clashes: Clash[], today: string): Opener | null {
  const meeting = [...meetings].filter((m) => m.date).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  if (!meeting) return null;
  const mine = items.filter((i) => i.project_id === meeting.project_id);
  const byId = new Map(items.map((i) => [i.id, i]));
  const tasks = mine.filter((i) => i.type === "action_item" && i.review_state === "auto");
  const line = (i: OpenerItem, note: string | null): Line => ({ id: i.id, text: i.text, owner: i.owner, note });
  const late = (i: OpenerItem) => (i.deadline_iso ? Math.round((day(today) - day(i.deadline_iso)) / DAY) : 0);

  const active = tasks.filter((i) => i.status !== "done");
  const blocked = active.filter((i) => i.status === "blocked");
  const overdue = active.filter((i) => i.status !== "blocked" && late(i) > 0).sort((a, b) => late(b) - late(a));
  const open = active
    .filter((i) => i.status !== "blocked" && late(i) <= 0)
    .sort((a, b) => (a.deadline_iso ?? "9999").localeCompare(b.deadline_iso ?? "9999"));

  return {
    meeting,
    overdue: overdue.map((i) => line(i, late(i) === 1 ? "1 day late" : `${late(i)} days late`)),
    blocked: blocked.map((i) => {
      const on = (i.depends_on ?? []).map((id) => byId.get(id)).filter((d) => d && d.status !== "done");
      return line(i, on.length ? `waiting for: ${on.map((d) => d!.text.replace(/[.\s]+$/, "")).join("; ")}` : null);
    }),
    open: open.map((i) => line(i, i.deadline_iso ? (late(i) === 0 ? "due today" : `due ${shortDate(i.deadline_iso)}`) : "no deadline")),
    done: tasks.filter((i) => i.status === "done" && i.meeting_id === meeting.id).map((i) => line(i, null)),
    changed: clashes.flatMap((c) => {
      const now = byId.get(c.item_b_id);
      return now?.meeting_id === meeting.id ? [{ id: now.id, text: c.description || now.text }] : [];
    }),
    toReview: mine.filter((i) => i.review_state !== "auto").length,
  };
}

/** Plain text for WhatsApp or the call chat. */
export function openerText(o: Opener): string {
  const block = (title: string, rows: { text: string; note?: string | null }[]) =>
    rows.length ? [`*${title}*`, ...rows.map((r) => `- ${r.text}${r.note ? ` (${r.note})` : ""}`), ""] : [];
  return [
    `Since "${o.meeting.title}" (${shortDate(o.meeting.date)})`, "",
    ...block("Late", o.overdue), ...block("Stuck", o.blocked), ...block("Still open", o.open),
    ...block("Done", o.done), ...block("Decisions that changed", o.changed),
  ].join("\n").trim();
}
