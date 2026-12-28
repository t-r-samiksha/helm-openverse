/** Direct calls to Groq's free plan, for jobs that need a specific model. */
import { withRetry } from "./retry.ts";

export async function groqChat(
  model: string,
  messages: { role: "system" | "user"; content: string }[],
  opts: { maxTokens?: number; timeoutMs?: number; delaysMs?: number[]; extra?: object } = {}
): Promise<string> {
  return withRetry(
    async () => {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
        body: JSON.stringify({ model, messages, temperature: 0, max_tokens: opts.maxTokens ?? 2000, ...opts.extra }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 40_000),
      });
      if (!res.ok) throw Object.assign(new Error(`Groq ${model} → ${res.status}: ${(await res.text()).slice(0, 250)}`), { statusCode: res.status });
      return (await res.json()).choices?.[0]?.message?.content ?? "";
    },
    { label: model, delaysMs: opts.delaysMs ?? [4_000, 12_000, 30_000] }
  );
}
