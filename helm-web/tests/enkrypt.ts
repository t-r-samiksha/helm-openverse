/** How Helm checked items before Helm Verifier. Kept only so the scorecard can compare the two. */
import { withRetry } from "../lib/retry.ts";

const BASE = "https://api.enkryptai.com";

// Our Enkrypt plan allows 10 calls a minute (X-Enkrypt-Ratelimit-Limit-Min). Waiting our turn is
// faster than being refused and retrying.
const PER_MINUTE = 10;
const calls: number[] = []; // start times, booked in advance
async function myTurn(maxWaitMs: number) {
  const now = Date.now();
  while (calls.length && calls[0] < now - 60_000) calls.shift();
  const last = calls.at(-1) ?? 0;
  const at = Math.max(now, last + 400, calls.length >= PER_MINUTE ? calls[calls.length - PER_MINUTE] + 60_500 : 0);
  if (at - now > maxWaitMs) throw new Error("Enkrypt queue is full");
  calls.push(at);
  await new Promise((r) => setTimeout(r, at - now));
}

export async function enkryptPost(path: string, body: unknown, maxWaitMs = 100_000) {
  return withRetry(
    async () => {
      await myTurn(maxWaitMs);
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
