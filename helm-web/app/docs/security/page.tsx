import type { Metadata } from "next";
import s from "../docs.module.css";

export const metadata: Metadata = { title: "Security and privacy" };

export default function Page() {
  return (
    <>
      <h1>Security and privacy</h1>
      <p>Meetings hold private things. This is how Helm looks after them.</p>
      <h2>Who can see what</h2>
      <ul>
        <li><b>Workspaces are separate.</b> The workspace comes from your verified sign-in and is added to every database call on the server. The database has its own rules that check the same thing.</li>
        <li><b>Leads and members differ.</b> Approving follow-ups, checking tasks and connecting tools need a team lead. The server decides, not the page.</li>
        <li><b>Private chats stay private.</b> Only the people in a private message or closed channel can read it.</li>
        <li><b>New pages start locked.</b> A server route is closed to members unless it has been opened on purpose.</li>
      </ul>
      <h2>Personal details</h2>
      <p>Before a transcript is saved or read by the AI that writes notes, Helm hides phone numbers, emails, card and bank numbers, UPI IDs, PAN and Aadhaar. This happens on our own server. With an uploaded recording, the audio is first turned into text by Groq, and Google Gemini may help tell voices apart. The details are hidden straight after.</p>
      <h2>Keeping the AI honest</h2>
      <ul>
        <li><b>Attacks are stopped.</b> If someone hides instructions for the AI inside a transcript, Helm refuses the whole meeting.</li>
        <li><b>Trust only goes down.</b> A check can lower a task&apos;s score but never raise it.</li>
        <li><b>No answer is not a pass.</b> If a check cannot run, the task goes to a person.</li>
        <li><b>Rejected items stay out of search.</b> Something nobody agreed to cannot come back as an answer.</li>
      </ul>
      <h2>Messages</h2>
      <p>Follow-ups need a lead&apos;s approval, and are checked for rude, threatening or private content first. Two things go out on their own: due-date reminders to a task&apos;s owner, and posts to a chat channel you connected.</p>
      <h2>Keys for other tools</h2>
      <p>Keys are encrypted with AES-256 before they are stored, are used only on the server, and are never shown again. Helm sends requests only to each tool&apos;s own address.</p>
      <h2>Who processes your data</h2>
      <table>
        <thead><tr><th>Service</th><th>What it does</th></tr></thead>
        <tbody>
          <tr><td>Supabase</td><td>Database and sign-in</td></tr>
          <tr><td>Vercel</td><td>Runs the website</td></tr>
          <tr><td>Adaption Labs</td><td>Runs the AI that writes notes and the AI that checks them</td></tr>
          <tr><td>Groq</td><td>Turns speech into text, drafts messages, and is the backup for notes and checks</td></tr>
          <tr><td>Google Gemini</td><td>Search by meaning, and telling voices apart</td></tr>
          <tr><td>Resend</td><td>Sends approved emails</td></tr>
          <tr><td>Jitsi</td><td>Video meeting rooms</td></tr>
        </tbody>
      </table>
      <p className={s.note}>Always tell people before you record them. The shared demo is public, so please don&apos;t put real meetings in it.</p>
    </>
  );
}
