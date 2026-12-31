import type { Metadata } from "next";
import Link from "next/link";
import s from "../docs.module.css";

export const metadata: Metadata = { title: "Use cases" };

const STORIES = [
  { who: "Software teams", said: "I'll fix the login bug before Thursday's release.",
    problem: "Promises made in stand-ups never reach Jira, so the release slips and nobody knows why.",
    helm: "The promise becomes a checked task and goes to Jira or Linear with the quote attached. The release shows as blocked until the bug is fixed.",
    watch: "Tasks finished on time, and blockers found before release day." },
  { who: "Agencies and consultants", said: "The client approved the second design, not the first.",
    problem: "Weeks later the client remembers it differently, and the team redoes work for free.",
    helm: "The old decision is marked as replaced. The client's exact words and the date are one search away.",
    watch: "Hours lost to rework, and disputes settled from the record." },
  { who: "Operations and vendors", said: "The vendor will confirm the price by Monday.",
    problem: "Monday passes. Everyone assumes someone else called.",
    helm: "The task turns at risk, and a polite follow-up is ready for the lead to approve. If the amount in the notes was never said, Helm flags it.",
    watch: "Overdue items, and time from late to done." },
  { who: "Sales and customer success", said: "We'll send the revised quote by Wednesday.",
    problem: "Small promises to customers get lost between calls, and trust goes with them.",
    helm: "Each promise has one owner and a date. Before the next call, the opener lists what was promised and what is still open.",
    watch: "Promises kept before the next call." },
  { who: "Colleges, clubs and NGOs", said: "Sound vendor main confirm kar dunga by Friday.",
    problem: "Volunteers talk in mixed languages and plan in group chats, so half the work is remembered by one person.",
    helm: "Helm understands Hinglish and Tanglish, and follows up in the same language.",
    watch: "Fewer last-minute surprises on event day." },
];

export default function Page() {
  return (
    <>
      <h1>Use cases</h1>
      <p>Helm fits any team whose work starts with a conversation. Here is what changes for five of them.</p>
      {STORIES.map((u) => (
        <div key={u.who} className={s.story}>
          <h2>{u.who}</h2>
          <q>{u.said}</q>
          <dl>
            <dt>The problem</dt><dd>{u.problem}</dd>
            <dt>With Helm</dt><dd>{u.helm}</dd>
            <dt>What to watch</dt><dd>{u.watch}</dd>
          </dl>
        </div>
      ))}
      <h2>What a team saves</h2>
      <p>Work it out for your own team: take the minutes someone spends after each meeting writing notes, creating tasks and chasing people. Multiply by your meetings in a month.</p>
      <p>For example, 30 minutes after each of 20 meetings is 10 hours a month. Helm does the writing and chasing, and leaves a person only the checking and approving.</p>
      <h2>Bringing it into a company</h2>
      <ol>
        <li>Start with one team and one weekly meeting.</li>
        <li>Connect the tracker and chat that team already uses, so nobody has to change habits.</li>
        <li>After a month, compare late tasks before and after in the weekly reports.</li>
        <li>Give each new team its own workspace.</li>
      </ol>
      <p>Next: <Link href="/docs/security">how Helm protects what your team says</Link>.</p>
    </>
  );
}
