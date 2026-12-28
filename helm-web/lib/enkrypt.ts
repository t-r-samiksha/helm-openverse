/** Enkrypt AI calls, and how its two scores become a starting trust score. */
import { withRetry } from "./retry.ts";

const BASE = "https://api.enkryptai.com";

export async function enkryptPost(path: string, body: unknown) {
  // Enkrypt enforces a per-minute rate limit (429); a meeting with many items
  // makes ~4 calls per item, so retry transient failures instead of failing
  // the whole upload.
  return withRetry(
    async () => {
      const res = await fetch(BASE + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: process.env.ENKRYPT_API_KEY! },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        // Surface the actual Enkrypt error body, not just the status — a 400 here
        // tells you exactly which field is wrong (e.g. "Missing pii.entities").
        const errBody = await res.text().catch(() => "");
        throw Object.assign(new Error(`Enkrypt ${path} → ${res.status}: ${errBody}`), {
          statusCode: res.status,
        });
      }
      return res.json();
    },
    { label: `enkrypt${path}`, delaysMs: [3_000, 8_000, 20_000] }
  );
}

export async function enkryptTrust(context: string, text: string, title: string) {
  const [adherence, relevancy] = await Promise.all([
    enkryptPost("/guardrails/adherence", { context, llm_answer: text }),
    enkryptPost("/guardrails/relevancy", {
      question: `What decisions and action items were discussed in "${title}"?`,
      llm_answer: text,
    }),
  ]);
  const adherence_score = parseFloat(adherence.summary?.adherence_score) || 0;
  const relevancy_score = parseFloat(relevancy.summary?.relevancy_score) || 0;
  return {
    base: adherence_score !== 1 ? 0 : relevancy_score === 1 ? 0.9 : 0.7,
    scores: { adherence_score, relevancy_score },
  };
}
