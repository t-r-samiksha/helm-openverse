/**
 * Weekly-report workflow. Ported to a real Mastra workflow and executed live
 * from POST /api/reports/weekly/generate: aggregate → persist → Slack.
 */
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { supabase as scoped } from "@/lib/db";
import { z } from "zod";
import { announce } from "@/lib/integrations";
import { weekSummary } from "../../week-summary";

const supa = () => scoped;

const inputSchema = z.object({ project_id: z.string() });

const aggregateStep = createStep({
  id: "aggregate-week",
  description: "Aggregate the last 7 days of meetings + items into a report row",
  inputSchema,
  outputSchema: z.object({
    project_id: z.string(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    report: z.any(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    zeroROI: z.array(z.string()),
  }),
  execute: async ({ inputData }) => {
    const supabase = supa();
    const { project_id } = inputData;
    const now = new Date();
    const periodEnd = now.toISOString();
    const periodStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const [meetingsRes, itemsRes] = await Promise.all([
      supabase.from("meetings").select("id, title").eq("project_id", project_id).gte("date", periodStart),
      supabase
        .from("items")
        .select("id, supersedes_id, text, type, status, meeting_id, created_at")
        .eq("project_id", project_id)
        .neq("review_state", "quarantined"),
    ]);
    // A failed read must not turn into a report full of zeros.
    const readError = meetingsRes.error ?? itemsRes.error;
    if (readError) throw new Error(readError.message);

    const allMeetings = meetingsRes.data ?? [];
    const summary = weekSummary(allMeetings, itemsRes.data ?? [], periodStart);

    const report = {
      project_id,
      period_start: periodStart,
      period_end: periodEnd,
      meetings_count: allMeetings.length,
      ...summary,
      generated_at: now.toISOString(),
    };

    const { error } = await supabase.from("reports").insert({
      project_id,
      week_start: periodStart.slice(0, 10),
      week_end: periodEnd.slice(0, 10),
      meetings_count: report.meetings_count,
      tasks_completed: report.items_completed,
      tasks_pending: report.items_pending + report.items_at_risk, // everything still to do
      major_decisions: report.major_decisions,
      meeting_roi_scores: report.meeting_roi_scores,
    });
    if (error) throw new Error(error.message);

    const zeroROI = summary.meeting_roi_scores.filter((m) => m.items_produced === 0).map((m) => `"${m.meeting_title}"`);
    return { project_id, report, zeroROI };
  },
});

const notifyStep = createStep({
  id: "notify-team",
  description: "Post the weekly report to the chat tools this workspace connected",
  inputSchema: aggregateStep.outputSchema,
  outputSchema: z.object({
    success: z.boolean(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    report: z.any(),
  }),
  execute: async ({ inputData }) => {
    const { report, zeroROI } = inputData;
    const lines = [
      `Helm weekly report, ${report.period_start.slice(0, 10)} to ${report.period_end.slice(0, 10)}`,
      `Meetings: ${report.meetings_count}`,
      `Done: ${report.items_completed}`,
      `Pending: ${report.items_pending}`,
      `Late or stuck: ${report.items_at_risk}`,
      ...report.major_decisions.slice(0, 3).map((d: string) => `Decided: ${d}`),
    ];
    if (zeroROI.length > 0) lines.push(`Meetings that produced nothing: ${zeroROI.join(", ")}`);
    await announce(inputData.project_id, lines.join("\n"));
    return { success: true, report };
  },
});

export const weeklyReportWorkflow = createWorkflow({
  id: "weekly-report",
  description: "Aggregates a project's last 7 days into a persisted weekly report and posts it to connected chat tools.",
  inputSchema,
  outputSchema: notifyStep.outputSchema,
})
  .then(aggregateStep)
  .then(notifyStep);

weeklyReportWorkflow.commit();
