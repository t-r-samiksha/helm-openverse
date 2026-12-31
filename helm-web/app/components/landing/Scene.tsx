"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Person, type Name } from "./people";
import s from "./landing.module.css";

const TALK: { who: Name; said: string; task?: number }[] = [
  { who: "Priya", said: "Stage lights kaun karega?" },
  { who: "Rahul", said: "Main karta hoon. 2 January tak stage lights book kar dunga, pakka.", task: 0 },
  { who: "Ananya", said: "Lights book aana apparam, naan rehearsal schedule ready pannidren by January 4.", task: 1 },
  { who: "Rahul", said: "Drone show bhi karein?" },
  { who: "Priya", said: "Not this year. I'll book the host by 5 January, maximum 75,000 rupees.", task: 2 },
];
const TASKS: { text: string; who: Name; due: string }[] = [
  { text: "Book the stage lights", who: "Rahul", due: "2 Jan" },
  { text: "Make the rehearsal schedule", who: "Ananya", due: "4 Jan" },
  { text: "Book the host, up to ₹75,000", who: "Priya", due: "5 Jan" },
];

/** What is on screen after each beat: lines spoken, tasks found, first task done. */
const BEATS = [
  { lines: 0, cards: 0, wait: 700 },
  { lines: 1, cards: 0, wait: 750 },
  { lines: 2, cards: 0, wait: 850 },
  { lines: 2, cards: 1, wait: 850 },
  { lines: 3, cards: 1, wait: 850 },
  { lines: 3, cards: 2, wait: 850 },
  { lines: 4, cards: 2, wait: 650 },
  { lines: 5, cards: 2, wait: 850 },
  { lines: 5, cards: 3, wait: 1300 },
  { lines: 5, cards: 3, done: true, wait: 0 },
];
const LAST = BEATS.length - 1;

/** A meeting plays out, and each promise lifts off the page and lands on the board. */
export default function Scene({ beat, setBeat }: { beat: number; setBeat: (b: number) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const marks = useRef<(HTMLElement | null)[]>([]);
  const cards = useRef<(HTMLElement | null)[]>([]);
  const was = useRef<(DOMRect | null)[]>([]);
  const { lines, cards: found, done, wait } = BEATS[beat];

  useEffect(() => {
    if (beat === LAST) return;
    const t = setTimeout(() => setBeat(beat + 1), wait);
    return () => clearTimeout(t);
  }, [beat, wait, setBeat]);

  // Move each card from where it was, or from the words it came from.
  useLayoutEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    cards.current.forEach((card, i) => {
      if (!card) { was.current[i] = null; return; }
      const now = card.getBoundingClientRect();
      const here = { ...now.toJSON(), top: now.top + scrollY } as DOMRect;
      const before = was.current[i];
      const mark = marks.current[i]?.getBoundingClientRect();
      const from = before ?? (beat > 0 && beat < LAST && mark ? ({ ...mark.toJSON(), top: mark.top + scrollY } as DOMRect) : null);
      was.current[i] = here;
      if (!from || calm) return;
      const [x, y] = [from.left - here.left, from.top - here.top];
      if (Math.abs(x) + Math.abs(y) < 2) return;
      card.animate(
        before
          ? [{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }]
          : [
              { transform: `translate(${x}px, ${y}px) scale(0.92)`, opacity: 0, background: "#ffe45e" },
              { transform: `translate(${x}px, ${y - 14}px) scale(1.02) rotate(-2deg)`, opacity: 1, background: "#ffe45e", offset: 0.25 },
              { transform: "none", background: "#fff" },
            ],
        { duration: before ? 600 : 850, easing: "cubic-bezier(0.3, 0.8, 0.25, 1)" }
      );
    });
  }, [beat]);

  function card(i: number) {
    const t = TASKS[i];
    const isDone = done && i === 0;
    return (
      <button key={i} type="button" ref={(el) => { cards.current[i] = el; }} className={s.sceneCard} data-done={isDone} aria-pressed={picked === i} onClick={() => setPicked(picked === i ? null : i)}>
        <b>{t.text}</b>
        <span><Person name={t.who} />{t.due}</span>
        <small data-wait={i === 1 && !done}>
          {i === 1 && !done ? "Waiting for Rahul" : <><Check size={15} strokeWidth={3} aria-hidden />{isDone ? "Finished" : i === 1 ? "Ready to start" : "All checks passed"}</>}
        </small>
      </button>
    );
  }

  const todo = TASKS.map((_, i) => i).filter((i) => i < found && !(done && i === 0));
  return (
    <div className={s.scene}>
      <div className={s.talk}>
        <h3>Fest final check</h3>
        {TALK.map((l, i) => {
          const lit = l.task !== undefined && (picked === null ? found > l.task || lines === i + 1 : picked === l.task);
          return (
            <div key={l.said} className={s.said} data-on={i < lines}>
              <Person name={l.who} />
              <p>{l.task === undefined ? l.said : <span ref={(el) => { marks.current[l.task!] = el; }} className={lit ? s.mark : undefined}>{l.said}</span>}</p>
            </div>
          );
        })}
      </div>
      <div className={s.lists}>
        <div><h3>To do <span>{todo.length}</span></h3>{todo.map(card)}</div>
        <div><h3>Done <span>{done ? 1 : 0}</span></h3>{done && card(0)}</div>
        {beat === LAST && (
          <button type="button" className={s.replay} onClick={() => { setPicked(null); was.current = []; setBeat(0); }}><RotateCcw size={16} aria-hidden />Play again</button>
        )}
      </div>
    </div>
  );
}
export const SCENE_END = LAST;
