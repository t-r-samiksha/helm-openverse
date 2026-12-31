/**
 * Reminder workflow. A real scheduled-style Mastra workflow, executed live from
 * POST /api/reminders/trigger: find items with deadlines within 2 days that are
 * still open, dedup against reminders sent in the last 24h, create reminder
 * rows, and post a summary to connected chat tools.
 */
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { supabase as scoped } from "@/lib/db";
import { z } from "zod";
import { sendEmail } from "@/lib/mailer";
import { announce } from "@/lib/integrations";

const supa = () => scoped;

const inputSchema = z.object({ project_id: z.string().optional() });

const DUE_ITEM = z.object({
  id: z.string(),
  text: z.string(),
  owner: z.string().nullable().optional(),
  deadline_iso: z.string(),
  project_id: z.string().nullable().optional(),
});

// Step 1 — find open items whose deadline falls within the next 2 days.
const findDueStep = createStep({
  id: "find-due-items",
  description: "Query open items with a deadline within 2 days",
  inputSchema,
  outputSchema: z.object({ due: z.array(DUE_ITEM) }),
  execute: async ({ inputData }) => {
    const supabase = supa();
    const now = new Date();
    const in2Days = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString();

    let q = supabase
      .from("items")
      .select("id, text, owner, deadline_iso, project_id, status")
      .in("status", ["open", "in_progress", "at_risk"])
      .not("deadline_iso", "is", null)
      .lte("deadline_iso", in2Days)
      .gte("deadline_iso", now.toISOString());
    if (inputData.project_id) q = q.eq("project_id", inputData.project_id);

    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const due = (data || []).map((i: { id: string; text: string; owner: string | null; deadline_iso: string; project_id: string | null }) => ({
      id: i.id,
      text: i.text,
      owner: i.owner,
      deadline_iso: i.deadline_iso,
      project_id: i.project_id,
    }));
    return { due };
  },
});

// Step 2 — dedup against reminders created in the last 24h, then insert + notify.
const createRemindersStep = createStep({
  id: "create-reminders",
  description: "24h-dedup, create reminder rows, and post a summary to connected chat tools",
  inputSchema: findDueStep.outputSchema,
  outputSchema: z.object({
    created: z.number(),
    skipped: z.number(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    reminders: z.array(z.any()),
  }),
  execute: async ({ inputData }) => {
    const supabase = supa();
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const created: any[] = [];
    let skipped = 0;
    const byWorkspace = !(await supabase.from("users").select("project_id").limit(1)).error;

    for (const item of inputData.due) {
      // Dedup: skip if a reminder for this item was created in the last 24h.
      const { data: recent } = await supabase
        .from("reminders")
        .select("id")
        .eq("item_id", item.id)
        .gte("created_at", dayAgo)
        .limit(1);
      if (recent && recent.length > 0) {
        skipped++;
        continue;
      }

      const dueStr = new Date(item.deadline_iso).toLocaleDateString();
      const message = `Reminder: "${item.text.slice(0, 80)}" is due ${dueStr}.`;
      const { data, error } = await supabase
        .from("reminders")
        .insert({ item_id: item.id, remind_at: item.deadline_iso, message, sent: false })
        .select()
        .single();
      if (!error && data) created.push(data);

      // Email the owner (best-effort). owner is a display name → look up the
      // matching user's email; skip the email if there's no match.
      if (item.owner) {
        let who = supabase.from("users").select("email").ilike("name", item.owner);
        if (byWorkspace && item.project_id) who = who.eq("project_id", item.project_id);
        const { data: owner } = await who.limit(1).maybeSingle();
        if (owner?.email) {
          await sendEmail(
            owner.email,
            `Helm reminder: "${item.text.slice(0, 60)}" is due ${dueStr}`,
            `<p>Reminder: <strong>${item.text}</strong> is due on <strong>${dueStr}</strong>.</p><p>Please update your progress in Helm.</p>`
          ).catch((e) => console.error("Reminder email failed:", e));
        }
      }
    }

    // Each workspace hears only about its own tasks.
    const byTeam = new Map<string, string[]>();
    for (const r of created) {
      const item = inputData.due.find((d) => d.id === r.item_id);
      if (item?.project_id) byTeam.set(item.project_id, [...(byTeam.get(item.project_id) ?? []), `${item.text} (${item.owner ?? "no owner"})`]);
    }
    await Promise.all([...byTeam].map(([team, lines]) => announce(team, [`Due in the next 2 days:`, ...lines].join("\n"))));

    return { created: created.length, skipped, reminders: created };
  },
});

export const reminderWorkflow = createWorkflow({
  id: "reminder",
  description:
    "Finds open items with deadlines within 2 days, dedups against the last 24h, creates " +
    "reminder rows and posts a summary to connected chat tools.",
  inputSchema,
  outputSchema: createRemindersStep.outputSchema,
})
  .then(findDueStep)
  .then(createRemindersStep);

reminderWorkflow.commit();
