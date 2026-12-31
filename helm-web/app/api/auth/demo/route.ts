import { NextResponse } from "next/server";

/**
 * POST /api/auth/demo { role: "lead" | "member" }
 * Closed until the demo has a workspace of its own: visitors must never see
 * real accounts.
 */
export async function POST() {
  return NextResponse.json({ error: "The demo is being set up. Please create an account for now." }, { status: 503 });
}
