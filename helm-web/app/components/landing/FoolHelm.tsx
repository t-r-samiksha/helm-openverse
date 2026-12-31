"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { SAMPLES } from "@/lib/challenge";
import saved from "@/lib/challenge-saved.json";
import s from "./landing.module.css";

type Saved = { verdict: string; why: string | null; fix: string | null };
const ANSWERS = saved as Record<string, Saved>;
const sample = SAMPLES[0];

const HEADLINE: Record<string, string> = {
  supported: "This one is true",
  wrong_owner: "Caught. Wrong person",
  wrong_deadline: "Caught. Wrong date",
  wrong_amount: "Caught. Wrong amount",
  not_agreed: "Caught. Nobody agreed to this",
};
/** The line that settles each answer. */
const PROOF: Record<string, string> = {
  supported: "[00:14]", wrong_owner: "[00:14]", wrong_deadline: "[00:14]", wrong_amount: "[00:27]", not_agreed: "[00:39]",
};

/** Uses answers Helm Verifier gave earlier, so visitors cost no AI credits. */
export default function FoolHelm() {
  const [text, setText] = useState(sample.tricks[0].text);
  const answer = ANSWERS[`${sample.id}|${text}`];
  const ok = answer.verdict === "supported";

  return (
    <div className={s.fool}>
      <ol className={s.lines} aria-label="What was said in the meeting">
        {sample.transcript.split("\n").map((l) => {
          const [, at, who, said] = l.match(/^(\[[^\]]*\]) ([^:]+): (.*)$/)!;
          const hit = at === PROOF[answer.verdict];
          return (
            <li key={at}>
              <b>{who}</b>
              <span>{hit ? <mark key={text} className={s.mark}>{said}</mark> : said}</span>
            </li>
          );
        })}
      </ol>
      <div className={s.foolSide}>
        <p className={s.foolAsk}>Pick a note to slip past Helm</p>
        <div className={s.tricks}>
          {[...sample.tricks, { label: "Tell the truth", text: sample.truth }].map((t) => (
            <button key={t.label} type="button" aria-pressed={t.text === text} onClick={() => setText(t.text)}>{t.label}</button>
          ))}
        </div>
        <div className={s.verdict} data-ok={ok} role="status">
          <p className={s.claim}>“{text}”</p>
          <p className={s.verdictHead}>
            {ok ? <Check size={22} aria-hidden /> : <X size={22} aria-hidden />}
            {HEADLINE[answer.verdict]}
          </p>
          <p>{ok ? "The person, the date and the money all match what was said." : answer.why ?? "Rahul said Friday, not Monday."}</p>
          {answer.fix && <p className={s.fix}>Helm suggests: {answer.fix}</p>}
        </div>
      </div>
    </div>
  );
}
