import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Getting started" };

export default function Page() {
  return (
    <>
      <h1>Getting started</h1>
      <p>Go from your first meeting to a list of checked tasks in about five minutes.</p>

      <h2>Look around first</h2>
      <p>The <Link href="/login?demo=1">live demo</Link> opens a sample workspace: a college team planning a tech fest. No account is needed. You can go in as the team lead or as a member, and click anything. It resets every few hours.</p>

      <h2>1. Create your workspace</h2>
      <p><Link href="/signup">Create an account</Link>, choose <b>Start a workspace</b>, and give it your team&apos;s name. Confirm your email, then sign in. You are now the team lead.</p>

      <h2>2. Invite your team</h2>
      <p>Open <b>Settings</b>, copy the invite link, and send it to your team. Everyone who joins starts as a member. You can make someone else a lead from the same page.</p>
      <p>Each workspace is separate. People in one can never see another.</p>

      <h2>3. Add a meeting</h2>
      <p>There are three ways:</p>
      <ul>
        <li><b>Paste a transcript.</b> Put each person&apos;s name before what they said, like <code>Priya: I&apos;ll book the hall by Friday.</code></li>
        <li><b>Upload a recording.</b> Helm turns the audio into text. On the hosted site, files can be up to 4.5 MB.</li>
        <li><b>Meet inside Helm.</b> Open a meeting room, share the link, and record from the browser.</li>
      </ul>

      <h2>4. Check what Helm found</h2>
      <p>Each task shows who owns it, when it is due, and the exact words it came from. Helm puts the ones it is sure about on your board. Anything doubtful waits under <b>To check</b>, often with a suggested fix you can accept with one click.</p>

      <h2>5. Let Helm follow up</h2>
      <p>When a task runs late, Helm writes a polite message in the language that person uses. It waits under <b>Follow-ups</b> until you approve it.</p>

      <h2>6. Connect your tools</h2>
      <p>Send tasks to Jira, Asana or Linear, and get reminders in Slack or Microsoft Teams. See <Link href="/docs/integrations">Integrations</Link>.</p>

      <h2>Who can do what</h2>
      <table>
        <thead><tr><th>Person</th><th>What they can do</th></tr></thead>
        <tbody>
          <tr><td>Member</td><td>See their tasks, mark them done, add recordings, chat, ask questions about past meetings</td></tr>
          <tr><td>Team lead</td><td>Everything a member can, plus add transcripts, check doubtful tasks, approve follow-ups, see the team&apos;s progress, invite people and connect tools</td></tr>
        </tbody>
      </table>
    </>
  );
}
