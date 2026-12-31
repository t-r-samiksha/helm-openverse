import { NextRequest, NextResponse } from "next/server";
import { demoSession } from "@/lib/demo";
import { checkRateLimit, clientKey } from "@/lib/security";

export const maxDuration = 60;

// POST /api/auth/demo { role: "lead" | "member" } : signs a visitor in to the sample workspace.
export async function POST(req: NextRequest) {
  if (!checkRateLimit(`demo:${clientKey(req)}`, 10)) {
    return NextResponse.json({ error: "Please wait a minute, then try again." }, { status: 429 });
  }
  const { role } = await req.json().catch(() => ({}));
  try {
    return NextResponse.json({ session: await demoSession(role === "lead" ? "lead" : "member") });
  } catch (e) {
    console.error("Demo sign-in failed:", e);
    return NextResponse.json({ error: "The demo could not open. Please try again in a minute, or create a free account." }, { status: 503 });
  }
}
