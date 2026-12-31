"use client";

import Link from "next/link";
import { btn, Page } from "../components/ui";
import results from "@/lib/scorecard.json";

type Count = { caught: number; of: number };
const pct = (c: Count) => (c.of ? Math.round((100 * c.caught) / c.of) : 0);

const MISTAKES: [string, string][] = [
  ["wrong_owner", "Wrong person"],
  ["wrong_deadline", "Wrong deadline"],
  ["wrong_amount", "Wrong amount"],
  ["not_agreed", "Never agreed"],
  ["invented", "Made up"],
];

/** One measure, so one highlighted bar and the rest in grey; the number is always written out. */
function Bars({ rows }: { rows: { name: string; note: string; count: Count; helm?: boolean }[] }) {
  return (
    <ul className="space-y-5">
      {rows.map((r) => (
        <li key={r.name} title={`${r.name}: ${r.count.caught} of ${r.count.of} mistakes caught`}>
          <div className="flex items-baseline justify-between gap-4">
            <p className={`text-sm ${r.helm ? "font-semibold text-ink" : "text-ink-2"}`}>{r.name}</p>
            <p className="shrink-0 text-sm text-ink-2">
              <span className={`tabular-nums text-base ${r.helm ? "font-semibold text-ink" : ""}`}>{pct(r.count)}%</span>
              <span className="ml-2 text-soft">{r.count.caught} of {r.count.of}</span>
            </p>
          </div>
          <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-fill">
            <div className="h-3 rounded-full" style={{ width: `${pct(r.count)}%`, background: r.helm ? "var(--accent)" : "#93a0c0" }} />
          </div>
          <p className="mt-1 text-sm text-soft">{r.note}</p>
        </li>
      ))}
    </ul>
  );
}

export default function ScorecardPage() {
  const { checking: c, notes: n, real: r } = results;
  return (
    <Page title="Scorecard" intro="How often Helm is right, measured on meetings it had never seen."
      actions={<Link href="/challenge" className={btn.primary}>Try to fool it yourself</Link>}>
      <p className="rounded-2xl bg-night px-7 py-8 text-2xl leading-snug font-semibold text-balance text-paper md:px-9 md:text-3xl">
        We planted {c.verifier.mistakes.of} mistakes in {c.meetings} practice meetings. Helm Verifier caught {c.verifier.mistakes.caught === c.verifier.mistakes.of ? "all of them" : c.verifier.mistakes.caught}
        {c.verifier.false_alarms.caught === 0
          ? `, and wrongly doubted none of the ${c.verifier.false_alarms.of} correct items.`
          : `, and wrongly doubted ${c.verifier.false_alarms.caught} of the ${c.verifier.false_alarms.of} correct items.`}
      </p>

      <section className="mt-10 border-t border-line pt-6">
        <h2 className="text-lg font-semibold text-ink">Mistakes caught by each checker</h2>
        <p className="mb-5 mt-1 text-sm text-soft">
          All three judged the same {c.same.items} items from {c.same.meetings} of the meetings.
        </p>
        <Bars
          rows={[
            { name: "Word rules", note: "Looks for the quote, the name and the amount in the transcript.", count: c.same.rules },
            { name: "Word rules and Enkrypt AI", note: "How Helm worked before. Enkrypt judges the quoted line, not the whole meeting.", count: c.same.before },
            { name: "Helm Verifier", note: "A second AI reads the whole meeting.", count: c.same.verifier, helm: true },
          ]}
        />
        <p className="mt-4 text-sm text-soft">
          Correct items wrongly doubted: rules {c.same.false_alarms.rules} of {c.same.right}, rules and Enkrypt {c.same.false_alarms.before} of {c.same.right}, Helm Verifier {c.same.false_alarms.verifier} of {c.same.right}.
        </p>
      </section>

      <section className="mt-10 border-t border-line pt-6">
        <h2 className="text-lg font-semibold text-ink">What kind of mistakes, in which language</h2>
        <p className="mb-4 mt-1 text-sm text-soft">Helm Verifier, all {c.meetings} meetings.</p>
        <div className="grid gap-8 sm:grid-cols-2">
          {[
            { head: "Mistake", rows: MISTAKES.map(([k, label]) => [label, (c.verifier.by_mistake as Record<string, Count>)[k]] as const) },
            { head: "Language", rows: Object.entries(c.verifier.by_language as Record<string, Count>) },
          ].map((t) => (
            <table key={t.head} className="w-full self-start text-sm">
              <thead>
                <tr className="border-b border-line-2 text-left text-soft">
                  <th scope="col" className="py-2 font-medium">{t.head}</th>
                  <th scope="col" className="py-2 text-right font-medium">Caught</th>
                </tr>
              </thead>
              <tbody>
                {t.rows.map(([label, v]) => (
                  <tr key={label} className="border-b border-line">
                    <th scope="row" className="py-2 text-left font-normal text-ink">{label}</th>
                    <td className="py-2 text-right tabular-nums text-ink">{v.caught} of {v.of}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      </section>

      <section className="mt-10 border-t border-line pt-6">
        <h2 className="text-lg font-semibold text-ink">How well Helm takes notes</h2>
        <p className="mb-5 mt-1 text-sm text-soft">Helm&apos;s own notes from {n.meetings} meetings, compared with a list of what was agreed in each. AI wrote these meetings and lists.</p>
        <dl className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          {([["Tasks and decisions found", n.found, n.agreed], ["Right person", n.owner_right, n.owners], ["Right deadline", n.deadline_right, n.deadlines]] as const).map(([label, a, b]) => (
            <div key={label}>
              <dt className="text-sm text-soft">{label}</dt>
              <dd className="mt-1 text-4xl font-semibold text-ink">{Math.round((100 * a) / b)}%</dd>
              <dd className="text-sm text-soft">{a} of {b}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-8 text-base font-semibold text-ink">On real recorded meetings</h3>
        <p className="mt-2 max-w-2xl leading-relaxed text-ink-2">
          Helm found <strong className="text-ink">{r.found} of the {r.tasks} tasks</strong> that people had written down for {r.meetings} real meetings, and named the right person for {r.right_person} of the {r.named} it found that belong to someone.
          It also wrote down many smaller points those lists leave out. An AI compared the lists, and every mark is in the project.
        </p>
        <p className="mt-2 text-sm text-soft">
          Meetings: <a className="underline hover:text-ink" href="https://groups.inf.ed.ac.uk/ami/corpus/">AMI Meeting Corpus</a>, CC BY 4.0. In English, about 20 to 33 minutes each. Most are design teams playing set roles. Helm read the corpus transcripts, not the audio.
        </p>
      </section>

      <section className="mt-10 border-t border-line pt-6 leading-relaxed text-ink-2">
        <h2 className="text-lg font-semibold text-ink">How far to trust these numbers</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Except for the real recorded ones, the meetings were written by AI, and we planted the mistakes. Real meetings are messier, so expect lower scores.</li>
          <li>We kept only items that a second AI also agreed with, which removed some confusing ones.</li>
          <li>These {c.meetings} meetings were never used to improve the checker. Ten others were.</li>
          <li>Last measured on {results.measured}. The test code is in the project.</li>
        </ul>
      </section>
    </Page>
  );
}
