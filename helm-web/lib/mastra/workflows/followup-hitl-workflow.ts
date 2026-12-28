/**
 * Follow-up HITL workflow — the human-in-the-loop showcase.
 * Ported from Helm/src/mastra/workflows/followup-hitl-workflow.ts and executed
 * live from the deployed app: POST /api/followup/draft runs it (draft → policy
 * check → suspend), and POST /api/followup/resolve resumes it with the
 * human's approve/reject decision. Nothing is "sent" without a human tap.
 */
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { FOLLOWUP_INSTRUCTIONS, LANGUAGE_STYLE, NUDGE_MODEL, followupAgent } from "../agents/followup-agent";
import { adaptionChat, hasAdaption } from "@/lib/adaption";
import { LANGUAGES } from "@/lib/language";
import { checkNudge } from "@/lib/safety";
import { stripReasoning } from "@/lib/model";

// Standalone schemas so downstream steps can `.extend()` them (a step's own
// `.outputSchema` is Mastra-wrapped and not extendable).
const draftInputSchema = z.object({
  item_id: z.string(),
  item_text: z.string(),
  owner: z.string(),
  deadline: z.string(),
  days_overdue: z.number(),
  tier: z.number().default(1),
  manager_cc: z.string().optional(),
  language: z.enum(LANGUAGES).optional(),
});
const draftOutputSchema = z.object({
  item_id: z.string(),
  item_text: z.string(),
  owner: z.string(),
  draft: z.string(),
  tier: z.number(),
});
const policyOutputSchema = draftOutputSchema.extend({ policy_passed: z.boolean() });
const approvalOutputSchema = z.object({
  item_id: z.string(),
  owner: z.string(),
  draft: z.string(),
  decision: z.string(),
  sent: z.boolean(),
});

// Step 1 — draft the nudge with the follow-up agent (real LLM call).
const draftNudgeStep = createStep({
  id: "draft-nudge",
  description: "Use the follow-up agent to draft a nudge message",
  inputSchema: draftInputSchema,
  outputSchema: draftOutputSchema,
  execute: async ({ inputData }) => {
    const { item_id, item_text, owner, deadline, days_overdue, tier, manager_cc, language = "English" } = inputData;
    const prompt = `Draft a Tier ${tier} follow-up for this task:
- Task: "${item_text}"
- Owner: ${owner}
- Deadline: ${deadline}
- Days overdue: ${days_overdue}${days_overdue ? "" : " (not late yet: this is a reminder)"}
${tier === 1 ? "Keep it gentle — this is the first nudge." : "This is an escalation — be firmer."}${
      manager_cc ? `\n- Loop in ${manager_cc} for visibility.` : ""
    }\n\n${LANGUAGE_STYLE[language]}`;

    if (language !== "English" && hasAdaption()) {
      try {
        const text = await adaptionChat(
          NUDGE_MODEL,
          [{ role: "system", content: FOLLOWUP_INSTRUCTIONS }, { role: "user", content: prompt }],
          { maxTokens: 1500, temperature: 0.4, timeoutMs: 25_000, delaysMs: [3_000] }
        );
        const draft = stripReasoning(text).trim();
        if (draft) return { item_id, item_text, owner, draft, tier };
      } catch (e) {
        console.error("Adaption draft failed; using the usual model:", e);
      }
    }

    const response = await followupAgent.generate([{ role: "user", content: prompt }]);
    // Strip any <think> block (some reasoning models emit one) so the emailed
    // nudge and the policy check see only the message text.
    return { item_id, item_text, owner, draft: stripReasoning(response.text), tier };
  },
});

// Step 2 — is this message fit to send? (lib/safety.ts)
const policyCheckStep = createStep({
  id: "policy-check",
  description: "Check the drafted nudge for insults, threats and private details",
  inputSchema: draftOutputSchema,
  outputSchema: policyOutputSchema,
  execute: async ({ inputData }) => {
    try {
      return { ...inputData, policy_passed: (await checkNudge(inputData.draft)).ok };
    } catch (e) {
      // No answer is never a pass.
      console.error("Nudge check unavailable:", e);
      return { ...inputData, policy_passed: false };
    }
  },
});

// Step 3 — human approval. SUSPEND here until resume({ approved }).
const humanApprovalStep = createStep({
  id: "human-approval",
  description: "Suspend and wait for a human to approve/reject the drafted nudge",
  inputSchema: policyOutputSchema,
  outputSchema: approvalOutputSchema,
  suspendSchema: z.object({
    message: z.string(),
    draft: z.string(),
    owner: z.string(),
    item_text: z.string(),
    policy_passed: z.boolean(),
  }),
  resumeSchema: z.object({ approved: z.boolean() }),
  execute: async ({ inputData, resumeData, suspend }) => {
    const { item_id, item_text, owner, draft, tier, policy_passed } = inputData;

    if (!resumeData) {
      return suspend({
        message: `Tier ${tier} follow-up drafted for ${owner}. Approve or reject.`,
        draft,
        owner,
        item_text,
        policy_passed,
      });
    }

    if (resumeData.approved) {
      return { item_id, owner, draft, decision: "approved", sent: true };
    }
    return { item_id, owner, draft, decision: "rejected", sent: false };
  },
});

export const followupHitlWorkflow = createWorkflow({
  id: "followup-hitl",
  description:
    "Drafts a follow-up nudge for an overdue item, checks it for insults, " +
    "threats and private details, then suspends for human approval. Nothing is sent without a human tap.",
  inputSchema: draftInputSchema,
  outputSchema: approvalOutputSchema,
})
  .then(draftNudgeStep)
  .then(policyCheckStep)
  .then(humanApprovalStep);

followupHitlWorkflow.commit();
