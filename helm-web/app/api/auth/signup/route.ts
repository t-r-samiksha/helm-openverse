import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

// POST /api/auth/signup — { name, email, password }
// Any role in the body is ignored: everyone starts as "employee" and a lead
// promotes them in Settings.
export async function POST(req: NextRequest) {
  try {
    const { email, password, name } = await req.json();
    if (!email || !password || !name?.trim()) {
      return NextResponse.json({ error: "Name, email and password are required" }, { status: 400 });
    }

    // Separate clients: signUp() can attach the new user's session to the
    // client that calls it, which would strip the service client's access.
    const anon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      noSession
    );
    const service = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      noSession
    );

    const origin = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || req.nextUrl.origin).replace(/\/+$/, "");
    const { data, error } = await anon.auth.signUp({
      email,
      password,
      options: { data: { name: name.trim() }, emailRedirectTo: `${origin}/login?verified=1` },
    });
    if (error) return NextResponse.json({ error: error.message }, { status: error.status ?? 400 });

    // Supabase answers a repeat signup with a placeholder user that has no identities.
    if (!data.user || data.user.identities?.length === 0) {
      return NextResponse.json(
        { error: "Could not create this account. If you already have one, sign in instead." },
        { status: 409 }
      );
    }

    const { error: profileErr } = await service
      .from("users")
      .insert({ id: data.user.id, email, name: name.trim(), role: "employee" });
    if (profileErr) {
      console.error("User profile insert failed:", profileErr.message);
      // Back the sign-up out so the person can simply try again.
      await service.auth.admin.deleteUser(data.user.id);
      return NextResponse.json({ error: "Account setup failed. Please try again." }, { status: 500 });
    }

    return NextResponse.json({ session: data.session }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
