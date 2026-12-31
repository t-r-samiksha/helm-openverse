"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import DemoLogin from "@/app/components/landing/DemoLogin";
import Field from "@/app/components/landing/Field";
import s from "@/app/components/landing/landing.module.css";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    // After clicking the email confirmation link, Supabase lands here. If it
    // established a session, go straight in; otherwise show a "verified" note.
    const params = new URLSearchParams(window.location.search);
    supabase.auth.getSession().then(({ data }) => {
      setDemo(params.get("demo") === "1");
      if (params.get("verified") === "1") setNotice("Email confirmed. You can sign in now.");
      if (data.session) router.replace("/");
    });
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.push("/");
  }

  return (
    <div>
      <h1>Sign in</h1>
      <form onSubmit={handleSubmit} className={s.form}>
        {notice && <p className={s.notice} role="status">{notice}</p>}
        {error && <p className={s.error} role="alert">{error}</p>}
        <Field label="Work email" type="email" value={email} onChange={setEmail} placeholder="you@company.com" autoComplete="email" />
        <Field label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
        <button type="submit" disabled={loading} className={s.primary}>{loading ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className={s.swap}>New to Helm? <Link href="/signup">Create an account</Link></p>
      <DemoLogin focus={demo} />
    </div>
  );
}
