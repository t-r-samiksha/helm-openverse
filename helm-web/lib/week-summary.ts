export type WeekItem = { type: string; text: string; status: string; meeting_id: string | null; created_at: string };

/**
 * The numbers in a weekly report. Tasks have no "last changed" date, so
 * completed means finished tasks that were agreed this week, while pending and
 * at risk count every task that is still unfinished today.
 */
export function weekSummary(meetings: { id: string; title: string }[], items: WeekItem[], since: string) {
  const start = new Date(since).getTime();
  const isNew = (i: WeekItem) => new Date(i.created_at).getTime() >= start;
  const tasks = items.filter((i) => i.type === "action_item");
  return {
    items_completed: tasks.filter((i) => i.status === "done" && isNew(i)).length,
    items_pending: tasks.filter((i) => ["open", "in_progress"].includes(i.status)).length,
    items_at_risk: tasks.filter((i) => ["at_risk", "blocked"].includes(i.status)).length,
    major_decisions: items.filter((i) => i.type === "decision" && isNew(i)).map((i) => i.text).slice(0, 10),
    meeting_roi_scores: meetings.map((m) => ({
      meeting_id: m.id,
      meeting_title: m.title,
      items_produced: items.filter((i) => i.meeting_id === m.id).length,
    })),
  };
}
