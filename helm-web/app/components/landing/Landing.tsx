"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Menu, ShipWheel, X } from "lucide-react";
import { face } from "./fonts";
import FoolHelm from "./FoolHelm";
import Product, { Person } from "./Product";
import Threads from "./Threads";
import Unblock from "./Unblock";
import { INTEGRATIONS, PLANS, ROADMAP, USE_CASES } from "./content";
import { LOGOS } from "./logos";
import s from "./landing.module.css";

const NAV = [["#product", "Product"], ["#use-cases", "Use cases"], ["#integrations", "Integrations"], ["#roadmap", "Roadmap"], ["#pricing", "Pricing"]];

const HEARD = ["“I'll do it, by Friday”", "“Wait, who's booking sound?”", "“Budget pachaas hazaar”", "“Not this year”"];
const LANES: { who: "Priya" | "Rahul" | "Ananya" | "Meera"; color: string; text: string }[] = [
  { who: "Priya", color: "#ffc845", text: "Get the permission letter" },
  { who: "Rahul", color: "#5fb4ff", text: "Confirm the sound vendor" },
  { who: "Ananya", color: "#ff8a9f", text: "Finish the stage plan" },
  { who: "Meera", color: "#46dba4", text: "Open the ticket page" },
];

const Logo = () => <Link href="/" className={s.logo}><ShipWheel size={26} aria-hidden />Helm</Link>;
const Actions = () => (
  <div className={s.actions}>
    <Link href="/login?demo=1" className={s.primary}>Try the live demo</Link>
    <Link href="/signup" className={s.secondary}>Create account</Link>
  </div>
);

export default function Landing() {
  const [menu, setMenu] = useState(false);

  return (
    <div className={`${s.page} ${face.variable}`}>
      <a href="#main" className={s.skip}>Skip to content</a>
      <header className={s.header}>
        <div>
          <Logo />
          <nav className={s.nav} data-open={menu} aria-label="Main" onClick={() => setMenu(false)}>
            {NAV.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          </nav>
          <Link href="/login" className={s.signin}>Sign in</Link>
          <Link href="/signup" className={s.primary}>Create account</Link>
          <button type="button" className={s.menu} aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      <main id="main">
        <section className={s.hero}>
          <h1>Where meetings turn into finished work</h1>
          <p>Helm finds what your team promised, checks it against the exact words, and follows up until it is done.</p>
          <Actions />
          <div className={s.loom} role="img" aria-label="Tangled threads of conversation pass through Helm and come out as one clear task for each person.">
            <Threads />
            <span className={s.wheel} aria-hidden><ShipWheel size={58} strokeWidth={1.6} /></span>
            <div className={s.heard} aria-hidden>{HEARD.map((q) => <span key={q}>{q}</span>)}</div>
            <div className={s.lanes} aria-hidden>
              {LANES.map((l) => <div key={l.who}><i style={{ background: l.color }}><Check size={14} strokeWidth={3.5} /></i><b>{l.text}</b><span>{l.who}</span></div>)}
            </div>
          </div>
        </section>

        <section id="product" className={s.product}>
          <div className={s.head}>
            <h2>One meeting, <span>and everyone knows what happens next.</span></h2>
            <p>Click around this sample team. Pick a task to see the words behind it.</p>
          </div>
          <Product />
        </section>

        <section className={s.problem}>
          <h2>A summary tells you what was said. <span>It won&apos;t tell you who is stuck, what changed since last week, or that it wrote down the wrong name.</span></h2>
          <div className={s.phone}>
            <p className={s.day}>Seven days after the meeting</p>
            <p>Wait, who was booking the sound?</p>
            <p data-me>I thought you were</p>
            <p>The notes say Ananya</p>
            <p data-me>I never said that</p>
          </div>
        </section>

        <section id="features" className={s.features}>
          <h2>The part after the meeting, <span>handled.</span></h2>
          <div className={s.bento}>
            <article className={s.cProof}>
              <div><h3>Every task shows its proof</h3><p>The exact words, the person, the date and the money are each checked. Then a second AI reads the meeting again.</p></div>
              <div className={s.proof}>
                <p><mark className={s.mark}>Sound vendor main confirm kar dunga by Friday.</mark></p>
                <ul>{["The words are in the meeting", "Rahul said them", "The date was agreed", "A second AI agrees"].map((c) => <li key={c}><Check size={16} strokeWidth={3} aria-hidden />{c}</li>)}</ul>
              </div>
            </article>
            <article className={s.cBlock}>
              <div><h3>Finds the one thing holding everyone up</h3><p>When it is done, Helm frees the waiting tasks by itself. Try it.</p></div>
              <Unblock />
            </article>
            <article className={s.cChange}>
              <div><h3>Notices when the plan changes</h3><p>Both versions are kept, with the reason.</p></div>
              <div className={s.change}><p><span>22 December</span><s>No celebrity host this year</s></p><p><span>29 December</span>A sponsor is paying, so there will be one</p></div>
            </article>
            <article className={s.cVoice}>
              <div><h3>Speaks the way your team does</h3><p>English, Hinglish and Tanglish, in and out.</p></div>
              <div className={s.voices}>
                <p><Person name="Rahul" />Kal tak bhej dunga</p><p><Person name="Ananya" />Naan naalaikku mudichiduren</p><p><Person name="Priya" />I&apos;ll send it tonight</p>
              </div>
            </article>
            <article className={s.cReport}>
              <div><h3>Writes the weekly report</h3><p>What got done, what is pending, and what was decided.</p></div>
              <dl className={s.report}><div><dt>Done</dt><dd>3</dd></div><div><dt>Pending</dt><dd>7</dd></div><div><dt>Decisions</dt><dd>7</dd></div></dl>
            </article>
          </div>
          <p className={s.also}>You also get a task board, a shared calendar, team chat, live meeting rooms, project briefs, and a personal page for everyone.</p>
        </section>

        <section className={s.dark}>
          <div className={s.head}>
            <h2>Go on, try to fool it. <span>AI notes can be neat, confident and wrong.</span></h2>
            <p>Change the note below and see which words give it away.</p>
          </div>
          <FoolHelm />
          <div className={s.score}>
            <p><b>167 of 167</b>mistakes caught, planted by us in our own practice meetings</p>
            <p><b>0 of 71</b>correct notes wrongly doubted in the same test</p>
            <p><b>3 languages</b>tested, plus recorded meetings from the <a href="https://groups.inf.ed.ac.uk/ami/corpus/">AMI Meeting Corpus</a></p>
          </div>
        </section>

        <section id="use-cases" className={s.cases}>
          <h2>Built for teams <span>that talk before they do.</span></h2>
          <div>
            {USE_CASES.map((u) => (
              <article key={u.who} style={{ "--thread": u.color } as React.CSSProperties}>
                <h3>{u.who}</h3>
                <q>{u.said}</q>
                <ArrowRight size={22} aria-hidden />
                <p>{u.does}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="integrations" className={s.integrations}>
          <div className={s.head}>
            <h2>Works where you work. <span>Checked tasks go straight to the tools your team already has.</span></h2>
          </div>
          <ul>
            {INTEGRATIONS.map((t) => (
              <li key={t.name}>
                <svg viewBox="0 0 24 24" width="34" height="34" fill={t.color} aria-hidden><path d={LOGOS[t.name]} /></svg>
                <h3>{t.name}</h3>
                <p>{t.does}</p>
                <em>Beta</em>
              </li>
            ))}
          </ul>
        </section>

        <section className={s.control}>
          <h2>You stay in control</h2>
          <ul>
            <li><b>Nothing sends itself</b>Every follow-up waits for a person to approve it.</li>
            <li><b>Private stays private</b>Private chats are visible only to the people in them.</li>
            <li><b>The right access</b>Members and team leads see different things, checked on the server.</li>
            <li><b>Details are hidden</b>Emails, phone numbers and card numbers are removed before notes are saved.</li>
          </ul>
        </section>

        <section id="roadmap" className={s.roadmap}>
          <h2>Where Helm is going</h2>
          <div>
            {ROADMAP.map((r) => <div key={r.when}><h3>{r.when}</h3><ul>{r.items.map((i) => <li key={i}>{i}</li>)}</ul></div>)}
          </div>
        </section>

        <section id="pricing" className={s.pricing}>
          <h2>Free in early access. <span>These are the prices we plan for later.</span></h2>
          <div>
            {PLANS.map((p) => (
              <article key={p.name}>
                <h3>{p.name}</h3>
                <p className={s.price}>{p.price}</p>
                <p>{p.per}</p>
                <ul>{p.items.map((i) => <li key={i}><Check size={17} strokeWidth={2.5} aria-hidden />{i}</li>)}</ul>
              </article>
            ))}
          </div>
        </section>

        <section className={s.end}>
          <Threads />
          <h2>Bring your next meeting. Leave with it handled.</h2>
          <Actions />
        </section>
      </main>

      <footer className={s.footer}>
        <Logo />
        <nav aria-label="Footer">
          {NAV.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          <a href="https://github.com/t-r-samiksha/helm-openverse">GitHub</a>
        </nav>
      </footer>
    </div>
  );
}
