"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Field from "@/app/components/landing/Field";
import s from "@/app/components/landing/landing.module.css";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    // The server creates the account and its profile. New accounts are always
    // plain members; a team lead promotes people from Settings.
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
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
        setNotice("Account created. Check your email to confirm, then sign in.");
      }
    } catch {
      setError("Could not reach Helm. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1>Create your account</h1>
      <form onSubmit={handleSubmit} className={s.form}>
        {notice && <p className={s.notice} role="status">{notice}</p>}
        {error && <p className={s.error} role="alert">{error}</p>}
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
