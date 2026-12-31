"use client";

import { useEffect, useState } from "react";
import { Square, Volume2 } from "lucide-react";
import { btn } from "../ui";

/** Reads a short summary aloud with the browser's own voice. */
export default function Listen({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);
  const can = typeof window !== "undefined" && "speechSynthesis" in window;
  useEffect(() => () => { if (can) window.speechSynthesis.cancel(); }, [can]);
  if (!can) return null;

  function toggle() {
    window.speechSynthesis.cancel();
    if (speaking) return setSpeaking(false);
    const words = new SpeechSynthesisUtterance(text);
    words.onend = words.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(words);
    setSpeaking(true);
  }
  return <button onClick={toggle} className={btn.quiet}>{speaking ? <Square size={16} aria-hidden /> : <Volume2 size={18} aria-hidden />}{speaking ? "Stop" : "Listen"}</button>;
}
