"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Menu, X } from "lucide-react";
import { body, display } from "./fonts";
import FoolHelm from "./FoolHelm";
import { FEATURES, INTEGRATIONS, PLANS, ROADMAP, USE_CASES } from "./content";
import s from "./landing.module.css";

const NAV = [["#how", "How it works"], ["#features", "Features"], ["#integrations", "Integrations"], ["#roadmap", "Roadmap"], ["#pricing", "Pricing"]];

const SAID: [string, string][] = [
  ["Priya", "Stage lights kaun karega?"],
  ["Ananya", "I can ask someone, maybe?"],
  ["Rahul", "Main karta hoon. 2 January tak stage lights book kar dunga, pakka."],
  ["Ananya", "Then I'll do the rehearsal schedule after that."],
];

export default function Landing() {
  const [menu, setMenu] = useState(false);
  const [shown, setShown] = useState(0);
  const feature = FEATURES[shown];

  return (
    <div className={`${s.page} ${display.variable} ${body.variable}`}>
      <a href="#main" className={s.skip}>Skip to content</a>
      <header className={s.header}>
        <Link href="/" className={s.logo}><span aria-hidden>⎈</span> Helm</Link>
        <nav className={s.nav} data-open={menu} aria-label="Main" onClick={() => setMenu(false)}>
          {NAV.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          <Link href="/login">Sign in</Link>
        </nav>
        <Link href="/signup" className={s.primary}>Create account</Link>
        <button type="button" className={s.menu} aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu(!menu)}>
          {menu ? <X /> : <Menu />}
        </button>
      </header>

      <main id="main">
        <section className={s.hero}>
          <div className={s.heroText}>
            <h1>Where meetings turn into finished work.</h1>
            <p>Helm finds what your team promised, checks it against the exact words, and follows up until it is done.</p>
            <div className={s.actions}>
              <Link href="/login?demo=1" className={s.primary}>Try the live demo</Link>
              <Link href="/signup" className={s.secondary}>Create account</Link>
            </div>
          </div>
          <div className={s.scene} role="img" aria-label="Rahul promises to book the stage lights by 2 January. Helm highlights his words and turns them into a checked task that ends up done.">
            <div className={s.talk} aria-hidden>
              {SAID.map(([who, said]) => (
                <p key={said}><b>{who}</b>{who === "Rahul" ? <mark className={`${s.mark} ${s.markHero}`}>{said}</mark> : said}</p>
              ))}
            </div>
            <div className={s.task} aria-hidden>
              <p className={s.taskTitle}>Book the stage lights</p>
              <p className={s.taskMeta}>Rahul, due 2 January</p>
              <ul>
                <li><Check size={16} /> Exact words found</li>
                <li><Check size={16} /> Right person</li>
                <li><Check size={16} /> Right date</li>
              </ul>
              <p className={s.taskState}><span>Open</span><span>Done</span></p>
            </div>
          </div>
        </section>

        <section className={s.problem}>
          <div>
            <h2>Everyone agreed. One week later, nobody remembers.</h2>
            <p>The meeting had notes. The notes had a summary. And still nobody booked the sound, because a summary does not chase anyone, does not notice a missed date, and does not tell you when it got a name wrong.</p>
          </div>
          <div className={s.phone}>
            <p className={s.day}>Seven days after the meeting</p>
            <p>Wait, who was booking the sound?</p>
            <p data-me>I thought you were</p>
            <p>The notes say Ananya</p>
            <p data-me>I never said that 😭</p>
          </div>
        </section>

        <section id="how" className={s.how}>
          <h2>One promise, all the way to done</h2>
          <ol>
            <li><h3>Bring the meeting</h3><p>Host it in Helm, upload a recording or paste the transcript.</p></li>
            <li><h3>Helm checks every note</h3><p>One AI writes, a second one checks. Anything doubtful goes to a person.</p></li>
            <li><h3>Everyone sees their part</h3><p>Tasks land on the board and calendar, and on each person&apos;s own page.</p></li>
            <li><h3>Helm follows through</h3><p>It spots what is late or stuck, writes the reminder, and tells people the moment they are unblocked.</p></li>
          </ol>
        </section>

        <section className={s.dark}>
          <div className={s.darkHead}>
            <h2>Go on, try to fool it</h2>
            <p>AI notes can be neat, confident and wrong. Here is a real test from Helm: change the note and see which words give it away.</p>
          </div>
          <FoolHelm />
        </section>

        <section id="features" className={s.features}>
          <h2>Everything that happens after the meeting</h2>
          <div className={s.featureGrid}>
            <div className={s.featureList}>
              {FEATURES.map((f, i) => (
                <button key={f.name} type="button" aria-expanded={i === shown} aria-controls="feature-shot" onClick={() => setShown(i)}>
                  <span>{f.name}</span>
                  {i === shown && <small>{f.text}</small>}
                </button>
              ))}
            </div>
            <div id="feature-shot" className={s.shot}>
              <Image key={feature.screen} src={`/screens/${feature.screen}.jpg`} alt={`${feature.name} in Helm`} width={1440} height={678} sizes="(max-width: 900px) 100vw, 760px" />
            </div>
          </div>
          <p className={s.also}>Also inside: team chat, a shared calendar, drag-and-drop board, live meeting rooms, project briefs, reminders and role-based access.</p>
        </section>

        <section id="use-cases" className={s.cases}>
          <h2>Built for teams that talk a lot</h2>
          <dl>
            {USE_CASES.map((u) => (
              <div key={u.who}>
                <dt>{u.who}</dt>
                <dd><q className={s.still}>{u.said}</q></dd>
                <dd>{u.does}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="integrations" className={s.integrations}>
          <div>
            <h2>Works with the tools you already use</h2>
            <p>Your team does not have to move. Helm sends checked work to where it already happens.</p>
          </div>
          <ul>
            {INTEGRATIONS.map((t) => (
              <li key={t.name}>
                <span className={s.tool} style={{ background: t.color }} aria-hidden>{t.name[0]}</span>
                <div><h3>{t.name} <em>Beta</em></h3><p>{t.does}</p></div>
              </li>
            ))}
          </ul>
        </section>

        <section className={s.trust}>
          <div>
            <h2>We tried to break it first</h2>
            <p className={s.big}>167 of 167</p>
            <p>We planted 167 mistakes in our own practice meetings, in English, Hinglish and Tanglish. Helm caught every one and raised no false alarm on 71 correct notes.</p>
            <p>We also tested it on recorded meetings from the <a href="https://groups.inf.ed.ac.uk/ami/corpus/">AMI Meeting Corpus</a>.</p>
          </div>
          <div>
            <h2>You stay in control</h2>
            <ul>
              <li><Check size={18} aria-hidden /> No follow-up is sent until a person approves it</li>
              <li><Check size={18} aria-hidden /> Private chats are visible only to the people in them</li>
              <li><Check size={18} aria-hidden /> Members and team leads have different access, checked on the server</li>
              <li><Check size={18} aria-hidden /> Emails and phone numbers are hidden before notes are saved</li>
            </ul>
          </div>
        </section>

        <section id="roadmap" className={s.roadmap}>
          <h2>Where Helm is going</h2>
          <div>
            {ROADMAP.map((r) => (
              <div key={r.when}><h3>{r.when}</h3><ul>{r.items.map((i) => <li key={i}>{i}</li>)}</ul></div>
            ))}
          </div>
        </section>

        <section id="pricing" className={s.pricing}>
          <h2>Free while we are in early access</h2>
          <p>This is the pricing we plan for later. You pay nothing today.</p>
          <div>
            {PLANS.map((p) => (
              <article key={p.name}>
                <h3>{p.name}</h3>
                <p className={s.price}>{p.price}</p>
                <p>{p.per}</p>
                <ul>{p.items.map((i) => <li key={i}>{i}</li>)}</ul>
              </article>
            ))}
          </div>
        </section>

        <section className={s.end}>
          <h2>Bring your next meeting. Leave with it handled.</h2>
          <div className={s.actions}>
            <Link href="/login?demo=1" className={s.primary}>Try the live demo</Link>
            <Link href="/signup" className={s.secondary}>Create account</Link>
          </div>
        </section>
      </main>

      <footer className={s.footer}>
        <span className={s.logo}><span aria-hidden>⎈</span> Helm</span>
        <nav aria-label="Footer">
          {NAV.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          <a href="https://github.com/t-r-samiksha/helm-openverse">GitHub</a>
        </nav>
      </footer>
    </div>
  );
}
