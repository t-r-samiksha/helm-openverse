import type { Metadata } from "next";
import Link from "next/link";
import { INTEGRATIONS } from "../../components/landing/content";
import { LOGOS } from "../../components/landing/logos";
import s from "../docs.module.css";

export const metadata: Metadata = { title: "Integrations" };

const GUIDES: Record<string, { id: string; steps: React.ReactNode[]; note?: string }> = {
  Jira: { id: "jira", steps: [
    <>Open <a href="https://id.atlassian.com/manage-profile/security/api-tokens">your Atlassian API tokens</a> and choose <b>Create API token</b>, the one without scopes. Name it Helm and copy it.</>,
    <>Find your project key. In a task called FEST-12, the key is <code>FEST</code>.</>,
    <>In Helm, enter your Jira address, your Jira email, the key and the token.</>,
  ], note: "Jira tokens expire, after a year at most. When yours does, disconnect and connect again with a new one." },
  Asana: { id: "asana", steps: [
    <>Open the <a href="https://app.asana.com/0/my-apps">Asana developer console</a> and create a personal access token. Copy it.</>,
    <>Open the project that should receive tasks and copy its link from the address bar.</>,
    <>In Helm, paste both.</>,
  ] },
  Linear: { id: "linear", steps: [
    <>In Linear, open <a href="https://linear.app/settings/account/security">Settings, Account, Security &amp; Access</a> and create a personal API key that can read and create issues.</>,
    <>Find your team&apos;s code. In an issue called ENG-12, the code is <code>ENG</code>.</>,
    <>In Helm, enter both.</>,
  ], note: "If you cannot create a key, ask a Linear admin to allow member API keys." },
  Slack: { id: "slack", steps: [
    <><a href="https://api.slack.com/apps?new_app=1">Create a Slack app</a> for your workspace and name it Helm.</>,
    <>Open <b>Incoming Webhooks</b>, turn it on, then add a new webhook and pick the channel.</>,
    <>Copy the address, which starts with <code>https://hooks.slack.com</code>, and paste it into Helm. A hello message appears in the channel.</>,
  ] },
  "Microsoft Teams": { id: "teams", steps: [
    <>In Teams, open the <b>Workflows</b> app and search for webhook. Choose the <b>Send webhook alerts to a channel</b> template.</>,
    <>Pick the team and channel, save, and copy the webhook address.</>,
    <>Paste it into Helm. A hello message appears in the channel.</>,
  ], note: "Your organisation decides who can use Workflows, so you may need to ask an admin." },
};

export default function Page() {
  return (
    <>
      <h1>Integrations</h1>
      <p>Helm sends checked tasks to your tracker, and posts reminders and the weekly report to your team chat. All five are in beta.</p>
      <h2>How it works</h2>
      <p>A team lead opens <Link href="/settings/integrations">Settings, Integrations</Link>, chooses a tool and enters its key. Helm tests the key right away, so you know it works.</p>
      <ul>
        <li><b>Trackers.</b> Open a task and choose <b>Send to Jira</b>, Asana or Linear. The task arrives with its due date, its owner&apos;s name in the description, the exact quote, and a link back to the proof. Each task is sent once.</li>
        <li><b>Team chat.</b> Reminders go out each morning for tasks due in the next two days. The weekly report posts on Mondays, and whenever a lead creates one.</li>
        <li><b>Only checked tasks leave Helm.</b> Anything still waiting for review cannot be sent.</li>
      </ul>
      {INTEGRATIONS.map(({ name, color }) => {
        const g = GUIDES[name];
        return (
          <div key={name}>
            <h2 id={g.id} className={s.tool}><svg viewBox="0 0 24 24" width="26" height="26" fill={color} aria-hidden><path d={LOGOS[name]} /></svg>{name}</h2>
            <ol>{g.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
            {g.note && <p className={s.note}>{g.note}</p>}
          </div>
        );
      })}
      <h2>Disconnecting</h2>
      <p>Choose <b>Disconnect</b> in Settings. Helm deletes the key. Tasks already sent stay in the other tool.</p>
    </>
  );
}
