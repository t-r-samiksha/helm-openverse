import type { Metadata } from "next";
import Journey from "./Journey";
import s from "../docs.module.css";

export const metadata: Metadata = { title: "How it works" };

export default function Page() {
  return (
    <>
      <h1>How it works</h1>
      <p>One idea runs through Helm: the AI that writes the notes never gets the last word.</p>
      <Journey />

      <h2>Two AIs that don&apos;t share a brain</h2>
      <p>Qwen writes the notes. DeepSeek, a different model from a different maker, reads the whole meeting and judges every note. Both run on Adaption Labs. If that service is down, two other models on Groq take over.</p>
      <p>Reading the whole meeting matters. An idea can sound agreed in one line and be rejected two minutes later.</p>

      <h2>Rules that can&apos;t be talked round</h2>
      <table>
        <thead><tr><th>Check</th><th>What it asks</th></tr></thead>
        <tbody>
          <tr><td>Words</td><td>Is this quote really in the meeting?</td></tr>
          <tr><td>Person</td><td>Was the owner speaking, or named, at that moment?</td></tr>
          <tr><td>Date</td><td>Did anyone say this deadline?</td></tr>
          <tr><td>Money</td><td>Does the amount match, including &quot;50k&quot;, &quot;2 lakh&quot; and &quot;pachaas hazaar&quot;?</td></tr>
          <tr><td>Second AI</td><td>Was this really agreed, by this person, for this date and amount?</td></tr>
        </tbody>
      </table>
      <p>Each task ends up with a trust score. Above 0.85 it goes on the board. From 0.60 to 0.85 a person checks it. Below that it is set aside and never shows up in search.</p>

      <h2>How we test it</h2>
      <p>We planted 167 mistakes in our own practice meetings, in English, Hinglish and Tanglish: wrong owners, wrong dates, wrong amounts, and ideas nobody agreed to. Helm caught every one, and doubted none of the 71 correct notes.</p>
      <p>We also use recorded meetings from the <a href="https://groups.inf.ed.ac.uk/ami/corpus/">AMI Meeting Corpus</a> by the University of Edinburgh and its partners (CC BY 4.0). Every name Helm put on a matched task was right. All the test files are <a href="https://github.com/t-r-samiksha/helm-openverse/tree/main/helm-web/tests">in the repository</a>.</p>

      <h2>Memory</h2>
      <p>Tasks, decisions and pieces of each transcript are stored by meaning, so a question finds the right moment even in different words. The same memory links tasks that depend on each other, and brings up older decisions that may clash with new ones. An AI then reads both before calling it a contradiction.</p>

      <h2>What it is built with</h2>
      <table>
        <thead><tr><th>Part</th><th>Technology</th></tr></thead>
        <tbody>
          <tr><td>Website</td><td>Next.js 16, React 19, TypeScript, Tailwind CSS, on Vercel</td></tr>
          <tr><td>Data</td><td>Supabase: Postgres, sign-in, live updates, and pgvector for search by meaning</td></tr>
          <tr><td>Notes and checking</td><td>Qwen and DeepSeek on Adaption Labs, with Groq as backup</td></tr>
          <tr><td>Speech</td><td>Whisper large v3 on Groq</td></tr>
          <tr><td>Workflows</td><td>Mastra, for follow-ups, reminders, risk checks and reports</td></tr>
          <tr><td>Search</td><td>Gemini embeddings, 3,072 numbers per piece of text</td></tr>
          <tr><td>Calls and email</td><td>Jitsi and Resend</td></tr>
        </tbody>
      </table>
      <p className={s.note}>The full source, setup steps and architecture are <a href="https://github.com/t-r-samiksha/helm-openverse">on GitHub</a>.</p>
    </>
  );
}
