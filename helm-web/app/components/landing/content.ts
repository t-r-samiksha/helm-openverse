/** Everything the landing page says, in one place. */

export const USE_CASES = [
  { color: "#5fb4ff", who: "Software teams", said: "I'll fix the login bug before Thursday's release.", does: "Becomes a checked task with an owner and a date. If the release depends on it, the release shows as blocked until it is done." },
  { color: "#ff8a9f", who: "Agencies", said: "The client approved the second design, not the first.", does: "The old decision is marked as replaced, with the client's exact words kept as proof when questions come up later." },
  { color: "#46dba4", who: "Operations", said: "The vendor will confirm the price by Monday.", does: "Monday passes with no update, so the task turns at risk and a polite follow-up is ready for you to approve." },
  { color: "#ffc845", who: "Colleges and clubs", said: "Sound vendor main confirm kar dunga by Friday.", does: "Helm understands Hinglish and Tanglish, so students can talk the way they always do." },
];

export const INTEGRATIONS = [
  { name: "Jira", color: "#1868DB", does: "Turn a checked task into a Jira issue, with its owner, date and proof." },
  { name: "Slack", color: "#611F69", does: "Post reminders and the weekly report to a channel." },
  { name: "Microsoft Teams", color: "#4F52B2", does: "Post reminders and the weekly report to a Teams channel." },
  { name: "Asana", color: "#C93B47", does: "Add checked tasks to an Asana project." },
  { name: "Linear", color: "#4A56C4", does: "Create Linear issues from what engineers promise in meetings." },
];

export const ROADMAP = [
  { when: "Now", items: ["Checked notes from transcripts and recordings", "Board, calendar, chat and weekly reports", "Contradictions and blockers across meetings", "English, Hinglish and Tanglish"] },
  { when: "Next", items: ["Two-way sync, so closing a Jira issue closes it in Helm", "Helm joins Google Meet, Zoom and Teams calls", "Company sign-in with Google and Microsoft", "More Indian languages"] },
  { when: "Later", items: ["Mobile app", "Warnings before a deadline is missed", "Private hosting for large companies"] },
];

export const PLANS = [
  { name: "Starter", price: "Free", per: "up to 5 people", items: ["10 meetings a month", "Checked notes and the task board", "Ask past meetings"] },
  { name: "Team", price: "₹399", per: "per person, per month", items: ["Unlimited meetings", "All five integrations", "Follow-ups, reports and contradictions"] },
  { name: "Business", price: "Let's talk", per: "for larger companies", items: ["Company sign-in", "Longer history and audit log", "Help with setup"] },
];
