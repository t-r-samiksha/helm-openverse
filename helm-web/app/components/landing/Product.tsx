"use client";

import { useState } from "react";
import { CalendarDays, Check, FileText, LayoutGrid, MessageCircleQuestion, Mic, Send } from "lucide-react";
import { Person, type Name } from "./people";
import Scene, { SCENE_END } from "./Scene";
import s from "./landing.module.css";

const TABS = [
  { id: "meeting", label: "Meeting", icon: Mic },
  { id: "board", label: "Board", icon: LayoutGrid },
  { id: "ask", label: "Ask", icon: MessageCircleQuestion },
  { id: "follow", label: "Follow-ups", icon: Send },
] as const;

const BOARD: [string, { text: string; who: Name; note?: string }[]][] = [
  ["Open", [{ text: "Book the stage lights", who: "Rahul", note: "2 Jan" }, { text: "Book the celebrity host", who: "Priya", note: "5 Jan" }]],
  ["Late", [{ text: "Confirm the sound vendor", who: "Rahul", note: "5 days late" }]],
  ["Stuck", [{ text: "Make the stage plan", who: "Ananya", note: "Needs the sound vendor" }, { text: "Finish the lighting layout", who: "Ananya", note: "Needs the sound vendor" }]],
  ["Done", [{ text: "Design the fest poster", who: "Ananya" }]],
];

/** A working miniature of Helm, with the sample fest team. */
export default function Product() {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("meeting");
  const [beat, setBeat] = useState(() => (matchMedia("(prefers-reduced-motion: reduce)").matches ? SCENE_END : 0));
  const [sent, setSent] = useState(false);

  return (
    <div className={s.window}>
      <div className={s.side}>
        <p className={s.team}>College fest</p>
        <div role="tablist" aria-label="Look around Helm">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls="product-view" aria-selected={tab === id} onClick={() => { setTab(id); setBeat(SCENE_END); }}>
              <Icon size={18} aria-hidden />{label}
            </button>
          ))}
        </div>
        <p className={s.sideNote}><CalendarDays size={16} aria-hidden /> Fest day, 23 January</p>
      </div>
      <div className={s.view} role="tabpanel" id="product-view" aria-labelledby={`tab-${tab}`} key={tab}>
        {tab === "meeting" && <Scene beat={beat} setBeat={setBeat} />}
        {tab === "board" && (
          <div className={s.board}>
            {BOARD.map(([name, cards]) => (
              <div key={name} data-col={name}>
                <h3>{name} <span>{cards.length}</span></h3>
                {cards.map((c) => <div key={c.text} className={s.card}><b>{c.text}</b><Person name={c.who} />{c.note && <small>{c.note}</small>}</div>)}
              </div>
            ))}
          </div>
        )}
        {tab === "ask" && (
          <div className={s.asked}>
            <p className={s.question}>Why did we change the venue?</p>
            <p className={s.answer}>The fest moved from the main auditorium to the open-air theatre, because the auditorium is taken for semester exams that day.</p>
            <div className={s.source}><FileText size={18} aria-hidden /><div><b>Fest planning, 22 December</b><p><mark className={s.mark}>Okay, then we are moving the fest from the main auditorium to the open-air theatre. That is final.</mark></p></div></div>
          </div>
        )}
        {tab === "follow" && (
          <div className={s.asked}>
            <p className={s.to}>To <Person name="Rahul" /> about the sound vendor, 5 days late</p>
            <p className={s.letter}>Hi Rahul, hope sab theek hai! Sound vendor ka confirmation 27 December tak karna tha, aur Ananya ka stage plan uspe ruka hai. Please aaj confirm kar dena, thanks!</p>
            <div className={s.approve}>
              {sent ? <p role="status"><Check size={18} aria-hidden /> Sent to Rahul</p> : <button type="button" onClick={() => setSent(true)}>Approve and send</button>}
              <span>Nothing leaves Helm until a person approves it.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
