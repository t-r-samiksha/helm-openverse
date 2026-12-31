import type { Metadata } from "next";

export const metadata: Metadata = { title: "All features" };

const FEATURES: [string, [string, string][]][] = [
  ["Bring meetings in", [
    ["Transcripts", "Paste or upload what was said."],
    ["Recordings", "Upload audio and Helm writes it down, with who said what."],
    ["Meeting rooms", "Hold the call inside Helm and record it from the browser."],
    ["Languages", "English, Hinglish and Tanglish, even mixed in one meeting."],
    ["Next meeting opener", "A short message on what was promised, what is late and what got done, ready to paste into a group chat."],
  ]],
  ["Know it is right", [
    ["Why trust this?", "Every task shows the exact quote and whether the person, date and money were really said."],
    ["Second opinion", "A different AI reads the whole meeting again and judges each task."],
    ["To check", "Doubtful tasks wait for a person instead of going on the board."],
    ["Suggested fixes", "If the owner, date or amount looks wrong, accept the correction with one click."],
    ["Try to fool Helm", "Change a true note and watch which words give it away."],
    ["Scorecard", "How well the checks work, measured on planted mistakes."],
  ]],
  ["Get it done", [
    ["Task board", "Open, in progress, at risk, blocked and done. Drag to move, or mark as done."],
    ["Blockers", "Helm finds the task holding up others, and frees them when it is finished."],
    ["Real dates", "\"By Friday\" and \"kal tak\" become dates on a calendar."],
    ["Late warnings", "A daily check marks tasks at risk before anyone has to ask."],
    ["Follow-ups", "Polite messages in the person's own language, sent only after a lead approves."],
    ["Send to your tracker", "Create the task in Jira, Asana or Linear with its proof attached."],
  ]],
  ["Remember everything", [
    ["Ask", "Ask a question about any past meeting and get an answer with the meeting named."],
    ["Decisions", "What was agreed, when, and which earlier decision it replaced."],
    ["Contradictions", "When two meetings disagree, Helm shows both and explains the difference."],
    ["Project brief", "Goal, progress and open work on one page, written from your meetings."],
  ]],
  ["Work as a team", [
    ["Home", "Leads see what needs them today. Members see their own work."],
    ["Chat", "Channels and private messages, live."],
    ["Calendar", "Meetings, due dates and reminders together."],
    ["Weekly report", "What got done, what is pending, what was decided, and which meetings produced nothing. Posts to Slack or Teams."],
    ["Team page", "Who has too much, who is stuck."],
    ["Workspaces", "Every team has its own, with an invite link and two levels of access."],
  ]],
];

export default function Page() {
  return (
    <>
      <h1>All features</h1>
      <p>Everything in Helm today.</p>
      {FEATURES.map(([group, rows]) => (
        <section key={group} style={{ padding: 0 }}>
          <h2>{group}</h2>
          <table>
            <thead><tr><th>Feature</th><th>What it does</th></tr></thead>
            <tbody>{rows.map(([name, does]) => <tr key={name}><td>{name}</td><td>{does}</td></tr>)}</tbody>
          </table>
        </section>
      ))}
    </>
  );
}
