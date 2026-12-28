import { NextRequest, NextResponse } from "next/server";
import { hasAdaption } from "@/lib/adaption";
import { getCaller } from "@/lib/auth";
import { MAX_CLAIM, SAMPLES, speakersOf } from "@/lib/challenge";
import saved from "@/lib/challenge-saved.json";
import { applyEvidence, checkEvidence } from "@/lib/evidence";
import { checkRateLimit } from "@/lib/security";
import { askVerifier, capTrust, type Verdict } from "@/lib/verifier";

export const maxDuration = 60;

const SAVED = saved as Record<string, Verdict>;
const seen = new Map<string, Verdict>();

/**
 * POST /api/challenge { sample, text }: runs the real checks on a visitor's
 * edit. Meetings are fixed and edits are short, so each try costs about 0.002
 * credits; the limits below cap the rest.
 */
export async function POST(req: NextRequest) {
  const caller = await getCaller(req);
  const who = caller?.kind === "user" ? caller.id : "service";
  const body = await req.json().catch(() => ({}));
  const sample = SAMPLES.find((s) => s.id === body.sample);
  const text = typeof body.text === "string" ? body.text.replace(/\s+/g, " ").trim() : "";
  if (!sample || !text) return NextResponse.json({ error: "Write a task or decision to check." }, { status: 400 });
  if (text.length > MAX_CLAIM) return NextResponse.json({ error: `Keep it under ${MAX_CLAIM} characters.` }, { status: 400 });

  const owner = speakersOf(sample.transcript).find((n) => new RegExp(`\\b${n}\\b`, "i").test(text)) ?? null;
  const key = `${sample.id}|${text}`;
  let verdict = seen.get(key) ?? null;
  let source: "live" | "saved" = "live";
  if (!verdict) {
    const allowed = checkRateLimit(`challenge:${who}`, 8) && checkRateLimit("challenge:all", 400, 86_400_000);
    if (allowed && hasAdaption()) {
      try {
        [verdict] = await askVerifier(sample.transcript, [{ text, owner, quote: sample.quote }], { delaysMs: [2_000], timeoutMs: 25_000, tries: 1 });
        if (verdict && seen.size < 500) seen.set(key, verdict);
      } catch (e) {
        console.error("Challenge check failed:", e);
      }
    }
    if (!verdict && SAVED[key]) [verdict, source] = [SAVED[key], "saved"];
    if (!verdict) {
      return NextResponse.json(
        { error: allowed ? "The second AI is busy. Wait a minute, or try one of the ready-made tricks." : "That's a lot of tries! Wait a minute and go again." },
        { status: 503 }
      );
    }
  }
  const evidence = checkEvidence({ text, owner, source_quote: sample.quote, transcript: sample.transcript });
  const { trust_score, review_state } = applyEvidence(capTrust(0.9, verdict), evidence);
  return NextResponse.json({ verdict, source, trust_score, review_state, amount: evidence.find((c) => c.id === "amount") ?? null });
}
