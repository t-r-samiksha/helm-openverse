/**
 * Pipeline supervisor workflow — a real Mastra workflow that orchestrates the
 * specialist extraction pipeline as explicit steps:
 *   extract (agent) → schema-validate (Zod) → trust-score (Helm
 *   Verifier + rules) → PII check → eval-score (Mastra scorers).
 *
 * This is the "supervisor orchestrating specialists" pattern, registered and
 * load-bearing. It runs independently of the production /api/pipeline route
 * (which writes to Supabase + pgvector); this workflow is the reasoning/validation
 * supervisor and is callable via POST /api/pipeline/supervise.
 */
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { extractionAgent } from "../agents/extraction-agent";
import { ExtractionResultSchema } from "../schemas/item.schema";
import { verify } from "@/lib/pipeline";
import { redactPII } from "@/lib/privacy";
import { scoreExtraction } from "../scorers/extraction-scorers";

const inputSchema = z.object({ transcript: z.string(), title: z.string().default("Untitled Meeting") });

const carrySchema = z.object({
  transcript: z.string(),
  title: z.string(),
  itemsJson: z.string(),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  items: z.array(z.any()),
  schema_valid: z.boolean().default(true),
  schema_issues: z.number().default(0),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  trust: z.array(z.any()).default([]),
  pii_flagged: z.boolean().default(false),
});

// Step 1 — extract with the agent, capture raw JSON for scoring.
const extractStep = createStep({
  id: "extract",
  description: "Run the extraction agent over the transcript",
  inputSchema,
  outputSchema: carrySchema,
  execute: async ({ inputData }) => {
    const response = await extractionAgent.generate([{ role: "user", content: inputData.transcript }]);
    const itemsJson = response.text.replace(/```json|```/g, "").trim();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let items: any[] = [];
    try {
      items = JSON.parse(itemsJson).items || [];
    } catch {
      /* leave empty */
    }
    return {
      transcript: inputData.transcript,
      title: inputData.title,
      itemsJson,
      items,
      schema_valid: true,
      schema_issues: 0,
      trust: [],
      pii_flagged: false,
    };
  },
});

// Step 2 — enforce the shared Zod schema.
const validateStep = createStep({
  id: "validate-schema",
  description: "Validate the extraction against ExtractionResultSchema",
  inputSchema: carrySchema,
  outputSchema: carrySchema,
  execute: async ({ inputData }) => {
    const parsed = ExtractionResultSchema.safeParse({ items: inputData.items });
    return { ...inputData, schema_valid: parsed.success, schema_issues: parsed.success ? 0 : parsed.error.issues.length };
  },
});

// Step 3 — Helm Verifier's second opinion → trust score per item.
const trustStep = createStep({
  id: "trust-score",
  description: "Helm Verifier and the evidence rules per item → trust score + review state",
  inputSchema: carrySchema,
  outputSchema: carrySchema,
  execute: async ({ inputData }) => ({
    ...inputData,
    trust: (await verify(inputData.items, inputData.transcript)).map(({ text, trust_score, review_state }) => ({ text, trust_score, review_state })),
  }),
});

// Step 4 — does the transcript contain personal details?
const piiStep = createStep({
  id: "pii-check",
  description: "Look for personal details in the transcript",
  inputSchema: carrySchema,
  outputSchema: carrySchema,
  execute: async ({ inputData }) => ({ ...inputData, pii_flagged: redactPII(inputData.transcript).count > 0 }),
});

// Step 5 — run the Mastra eval scorers on the extraction.
const scoreStep = createStep({
  id: "eval-score",
  description: "Score the extraction with the 4 Mastra extraction scorers",
  inputSchema: carrySchema,
  outputSchema: z.object({
    title: z.string(),
    item_count: z.number(),
    schema_valid: z.boolean(),
    schema_issues: z.number(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    trust: z.array(z.any()),
    pii_flagged: z.boolean(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    scores: z.record(z.string(), z.any()),
  }),
  execute: async ({ inputData }) => {
    const scores = await scoreExtraction(inputData.itemsJson);
    return {
      title: inputData.title,
      item_count: inputData.items.length,
      schema_valid: inputData.schema_valid,
      schema_issues: inputData.schema_issues,
      trust: inputData.trust,
      pii_flagged: inputData.pii_flagged,
      scores,
    };
  },
});

export const pipelineSupervisorWorkflow = createWorkflow({
  id: "pipeline-supervisor",
  description:
    "Supervisor workflow orchestrating the extraction pipeline as steps: extract → " +
    "schema-validate → Helm Verifier trust-score → PII check → Mastra eval scoring.",
  inputSchema,
  outputSchema: scoreStep.outputSchema,
})
  .then(extractStep)
  .then(validateStep)
  .then(trustStep)
  .then(piiStep)
  .then(scoreStep);

pipelineSupervisorWorkflow.commit();
