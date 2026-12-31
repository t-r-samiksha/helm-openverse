"use client";

import { useState } from "react";
import { Check, Lock } from "lucide-react";
import s from "./landing.module.css";

/** Finish the blocker and watch the waiting tasks open. */
export default function Unblock() {
  const [done, setDone] = useState(false);
  return (
    <div className={s.unblock} data-done={done}>
      <div className={s.blocker}>
        <b>Confirm the sound vendor</b>
        <span>Rahul</span>
        <button type="button" onClick={() => setDone(!done)}>{done ? "Undo" : "Mark as done"}</button>
      </div>
      <svg viewBox="0 0 80 160" preserveAspectRatio="none" aria-hidden>
        <path d="M0 80 C40 80 40 38 80 38" /><path d="M0 80 C40 80 40 122 80 122" />
      </svg>
      <div className={s.waiting} role="status">
        {["Make the stage plan", "Finish the lighting layout"].map((t) => (
          <div key={t}>{done ? <Check size={16} aria-hidden /> : <Lock size={16} aria-hidden />}<b>{t}</b><span>{done ? "Ananya can start" : "Ananya is waiting"}</span></div>
        ))}
      </div>
    </div>
  );
}
