import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { checkRateLimit } from "@/lib/security";

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

// POST /api/auth/signup { name, email, password, workspace } to start a workspace,
// or { name, email, password, code } to join one with its invite code.
// Whoever starts a workspace leads it; everyone who joins is a plain member.
// A role in the body is ignored.
export async function POST(req: NextRequest) {
  try {
    if (!checkRateLimit("signup:all", 30)) return fail(429, "Many people are signing up right now. Please try again in a minute.");
    const { email: typed, password, name, workspace, code } = await req.json();
    const email = String(typed ?? "").trim().toLowerCase();
    if (!email || !password || !name?.trim()) return fail(400, "Name, email and password are required");

    // Separate clients: signUp() can attach the new user's session to the
    // client that calls it, which would strip the service client's access.
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, noSession);
    const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, noSession);

    // Before supabase/workspaces.sql has been run there is only one workspace.
    const probe = await service.from("projects").select("invite_code").limit(1);
    const ready = probe.error?.code !== "42703";
    if (ready && probe.error) throw new Error(probe.error.message);

    let teamId: string | null = null;
    if (ready && code) {
      const { data } = await service.from("projects").select("id").eq("invite_code", String(code).trim().toLowerCase()).eq("is_demo", false).maybeSingle();
      if (!data) return fail(400, "That invite code does not match any workspace. Check it with your team lead.");
      teamId = data.id;
    } else if (ready && !String(workspace ?? "").trim()) {
      return fail(400, "Give your workspace a name, or enter an invite code to join your team.");
    }

    const origin = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || req.nextUrl.origin).replace(/\/+$/, "");
    const known = await service.from("users").select("id").in("email", [email, String(typed).trim()]).limit(1);
    if (known.error) throw new Error(known.error.message);
    if (known.data.length) {
      // Only reaches people who have not confirmed yet.
      await anon.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${origin}/login?verified=1` } });
      return fail(409, "There is already an account with this email. Sign in, or open the confirmation link in your inbox.");
    }

    const { data, error } = await anon.auth.signUp({
      email,
      password,
      options: { data: { name: name.trim() }, emailRedirectTo: `${origin}/login?verified=1` },
    });
    if (error) return fail(error.status ?? 400, error.message);

    // Supabase answers a repeat signup with a placeholder user that has no identities.
    if (!data.user || data.user.identities?.length === 0) {
      return fail(409, "Could not create this account. If you already have one, sign in instead.");
    }
    const userId = data.user.id;
    // Never touch an account that this request did not create.
    const taken = await service.from("users").select("id").eq("id", userId).maybeSingle();
    if (taken.error || taken.data) return fail(409, "There is already an account with this email. Sign in instead.");

    let created: string | null = null;
    try {
      if (ready && !teamId) {
        const { data: ws, error: wsErr } = await service
          .from("projects")
          .insert({ name: String(workspace).trim().slice(0, 60), created_by: userId })
          .select("id")
          .single();
        if (wsErr) throw new Error(wsErr.message);
        created = teamId = ws.id as string;
        await service.from("channels").insert({ project_id: teamId, name: "general", is_dm: false });
      }
      const { error: profileErr } = await service.from("users").insert({
        id: userId,
        email,
        name: name.trim(),
        role: created ? "manager" : "employee",
        ...(ready && { project_id: teamId }),
      });
      if (profileErr) throw new Error(profileErr.message);
    } catch (e) {
      console.error("Account setup failed:", e);
      // Back the sign-up out so the person can simply try again.
      if (created) await service.from("projects").delete().eq("id", created);
      await service.auth.admin.deleteUser(userId);
      return fail(500, "Account setup failed. Please try again.");
    }

    return NextResponse.json({ session: data.session }, { status: 201 });
  } catch (error: unknown) {
    return fail(500, error instanceof Error ? error.message : "unknown error");
  }
}
