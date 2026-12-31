"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Field from "@/app/components/landing/Field";
import s from "@/app/components/landing/landing.module.css";

export default function SignupPage() {
  return <Suspense><Signup /></Suspense>;
}

function Signup() {
  const router = useRouter();
  const invited = useSearchParams().get("code") ?? "";
  const [joining, setJoining] = useState(!!invited);
  const [workspace, setWorkspace] = useState("");
  const [code, setCode] = useState(invited);
  const [team, setTeam] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Shows whose workspace an invite code opens.
  useEffect(() => {
    if (!joining || code.trim().length < 8) return;
    const wait = setTimeout(() => {
      fetch(`/api/auth/invite?code=${encodeURIComponent(code.trim())}`).then((r) => r.json()).then((d) => setTeam(d.name ?? null)).catch(() => {});
    }, 300);
    return () => clearTimeout(wait);
  }, [joining, code]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, ...(joining ? { code } : { workspace }) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not create the account.");
        return;
      }
      if (data.session) {
        await supabase.auth.setSession(data.session);
        router.push("/");
      } else {
        setNotice(`Almost done. Open the link we sent to ${email}, then sign in.`);
      }
    } catch {
      setError("Could not reach Helm. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1>{joining && team ? `Join ${team}` : "Create your account"}</h1>
      <form onSubmit={handleSubmit} className={s.form}>
        {notice && <p className={s.notice} role="status">{notice}</p>}
        {error && <p className={s.error} role="alert">{error}</p>}
        <fieldset className={s.choice}>
          <legend>What would you like to do?</legend>
          <label><input type="radio" name="how" checked={!joining} onChange={() => setJoining(false)} /> Start a workspace</label>
          <label><input type="radio" name="how" checked={joining} onChange={() => setJoining(true)} /> Join my team</label>
        </fieldset>
        {joining ? (
          <Field label="Invite code" type="text" value={code} onChange={(v) => { setCode(v); setTeam(null); }} placeholder="From your team lead" autoComplete="off" />
        ) : (
          <Field label="Workspace name" type="text" value={workspace} onChange={setWorkspace} placeholder="Your team or company" autoComplete="organization" />
        )}
        <Field label="Your name" type="text" value={name} onChange={setName} autoComplete="name" />
        <Field label="Work email" type="email" value={email} onChange={setEmail} placeholder="you@company.com" autoComplete="email" />
        <Field label="Password" type="password" value={password} onChange={setPassword} autoComplete="new-password" minLength={6} />
        <button type="submit" disabled={loading} className={s.primary}>{loading ? "Creating your account…" : "Create account"}</button>
      </form>
      <p className={s.swap}>We&apos;ll email you a link to confirm it&apos;s you.</p>
      <p className={s.swap}>Already have an account? <Link href="/login">Sign in</Link></p>
    </div>
  );
}
