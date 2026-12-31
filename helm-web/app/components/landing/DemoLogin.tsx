"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import s from "./landing.module.css";

/** One-click entry to the sample workspace. No password is ever shown or sent. */
export default function DemoLogin({ focus }: { focus: boolean }) {
  const router = useRouter();
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open(role: "lead" | "member") {
    setOpening(role);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const { error } = await supabase.auth.setSession(data.session);
      if (error) throw error;
      router.push("/");
    } catch (e) {
      setError((e instanceof Error && e.message) || "Could not open the demo. Please try again.");
      setOpening(null);
    }
  }

  return (
    <section className={s.demo} data-focus={focus} aria-labelledby="demo-title">
      <h2 id="demo-title">Just looking? Explore the demo</h2>
      <p>A sample college fest team, ready to use. No account needed.</p>
      <div>
        <button type="button" disabled={!!opening} onClick={() => open("lead")}>{opening === "lead" ? "Opening…" : "As a team lead"}</button>
        <button type="button" disabled={!!opening} onClick={() => open("member")}>{opening === "member" ? "Opening…" : "As a member"}</button>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
    </section>
  );
}
