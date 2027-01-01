/** Adaption Labs' hosted models: Helm Verifier and nudges in the team's language. */
import { firstAnswer, withRetry } from "./retry.ts";

export const hasAdaption = () => !!process.env.ADAPTION_API_KEY;

export async function adaptionChat(
  model: string,
  messages: { role: "system" | "user"; content: string }[],
  opts: { maxTokens?: number; temperature?: number; timeoutMs?: number; delaysMs?: number[]; secondTryMs?: number } = {}
): Promise<string> {
  const ask = async (stop?: AbortSignal) => {
    const limit = AbortSignal.timeout(opts.timeoutMs ?? 60_000);
    const res = await fetch("https://api.prod.adaptionlabs.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.ADAPTION_API_KEY}` },
      body: JSON.stringify({ model, messages, temperature: opts.temperature ?? 0, max_tokens: opts.maxTokens ?? 8000 }),
      signal: stop ? AbortSignal.any([stop, limit]) : limit,
    });
    if (!res.ok) throw Object.assign(new Error(`Adaption → ${res.status}: ${(await res.text()).slice(0, 200)}`), { statusCode: res.status });
    const r = await res.json();
    return r.choices?.[0]?.message?.content ?? "";
  };
  return withRetry(
    // Now and then a request hangs. Ask again instead of waiting for it, and take the first answer.
    () => (opts.secondTryMs ? firstAnswer([ask, ask], opts.secondTryMs) : ask()),
    // Adaption asks for a full minute after a rate limit.
    { label: model, delaysMs: opts.delaysMs ?? [5_000, 60_000] }
  );
}
