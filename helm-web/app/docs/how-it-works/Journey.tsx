import s from "./journey.module.css";

const STEPS = [
  ["Meeting", "A transcript, a recording or a live call"],
  ["Protect", "Private details are hidden and attacks on the AI are stopped"],
  ["Write", "The first AI lists tasks and decisions, with the exact words for each"],
  ["Check", "The second AI and fixed rules look for anything that is not true"],
];
const ENDS = [["Sure", "Goes on the board"], ["Doubtful", "Waits for a person"], ["Not true", "Set aside"]];

/** What happens to one meeting, start to end. */
export default function Journey() {
  return (
    <div className={s.journey}>
      <ol>
        {STEPS.map(([name, does]) => <li key={name}><b>{name}</b><span>{does}</span></li>)}
      </ol>
      <ul aria-label="Where a task can end up">
        {ENDS.map(([name, does]) => <li key={name}><b>{name}</b><span>{does}</span></li>)}
      </ul>
      <p>From the board: deadlines are watched, blockers are found, follow-ups wait for approval, and the task can go to Jira, Asana or Linear.</p>
    </div>
  );
}
