import type { Metadata } from "next";
import { ROADMAP } from "../../components/landing/content";

export const metadata: Metadata = { title: "Roadmap" };

const WHY: Record<string, string> = {
  Now: "Working in Helm today.",
  Next: "What teams need before Helm can be their only place for meeting work.",
  Later: "Bigger steps, once the basics are loved.",
};

export default function Page() {
  return (
    <>
      <h1>Roadmap</h1>
      <p>Where Helm is today and where it goes next. The order may change as teams tell us what matters most.</p>
      {ROADMAP.map((r) => (
        <div key={r.when}>
          <h2>{r.when}</h2>
          <p>{WHY[r.when]}</p>
          <ul>{r.items.map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      ))}
      <h2>Tell us what to build</h2>
      <p>Open an issue on <a href="https://github.com/t-r-samiksha/helm-openverse/issues">GitHub</a>.</p>
    </>
  );
}
