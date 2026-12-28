/** Adaption Labs' hosted models: Helm Verifier and nudges in the team's language. */
import { withRetry } from "./retry.ts";

export const hasAdaption = () => !!process.env.ADAPTION_API_KEY;

export async function adaptionChat(
  model: string,
  messages: { role: "system" | "user"; content: string }[],
  opts: { maxTokens?: number; temperature?: number; timeoutMs?: number; delaysMs?: number[] } = {}
): Promise<string> {
  return withRetry(
    async () => {
      const res = await fetch("https://api.prod.adaptionlabs.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.ADAPTION_API_KEY}` },
        body: JSON.stringify({ model, messages, temperature: opts.temperature ?? 0, max_tokens: opts.maxTokens ?? 8000 }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
      });
      if (!res.ok) throw Object.assign(new Error(`Adaption → ${res.status}: ${(await res.text()).slice(0, 200)}`), { statusCode: res.status });
      const r = await res.json();
      return r.choices?.[0]?.message?.content ?? "";
    },
    // Adaption asks for a full minute after a rate limit.
    { label: model, delaysMs: opts.delaysMs ?? [5_000, 60_000] }
  );
}
