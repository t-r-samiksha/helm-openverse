import Link from "next/link";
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
            <p className={`text-sm ${r.helm ? "font-semibold text-white" : "text-slate-300"}`}>{r.name}</p>
            <p className="shrink-0 text-sm text-slate-300">
              <span className={`font-mono text-base ${r.helm ? "font-semibold text-white" : ""}`}>{pct(r.count)}%</span>
              <span className="ml-2 text-slate-400">{r.count.caught} of {r.count.of}</span>
            </p>
          </div>
          <div className="mt-1.5 h-3 bg-slate-900">
            <div className="h-3 rounded-r" style={{ width: `${pct(r.count)}%`, background: r.helm ? "var(--accent)" : "var(--text-tertiary)" }} />
          </div>
          <p className="mt-1 text-xs text-slate-400">{r.note}</p>
        </li>
      ))}
    </ul>
  );
}

export default function ScorecardPage() {
  const { checking: c, notes: n, real: r } = results;
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-6">
      <h1 className="font-display text-2xl font-semibold text-white">Scorecard</h1>
      <p className="mt-3 max-w-2xl font-display text-xl leading-snug text-slate-100">
        We planted {c.verifier.mistakes.of} mistakes in {c.meetings} practice meetings. Helm Verifier caught {c.verifier.mistakes.caught === c.verifier.mistakes.of ? "all of them" : c.verifier.mistakes.caught}
        {c.verifier.false_alarms.caught === 0
          ? `, and wrongly doubted none of the ${c.verifier.false_alarms.of} correct items.`
          : `, and wrongly doubted ${c.verifier.false_alarms.caught} of the ${c.verifier.false_alarms.of} correct items.`}
      </p>
      <Link href="/challenge" className="mt-4 inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500">
        Try to fool it yourself
      </Link>

      <section className="mt-10 border-t border-slate-800 pt-6">
        <h2 className="font-display text-lg font-semibold text-white">Mistakes caught by each checker</h2>
        <p className="mb-5 mt-1 text-sm text-slate-400">
          All three judged the same {c.same.items} items from {c.same.meetings} of the meetings.
        </p>
        <Bars
          rows={[
            { name: "Word rules", note: "Looks for the quote, the name and the amount in the transcript.", count: c.same.rules },
            { name: "Word rules + Enkrypt AI", note: "How Helm worked before. Enkrypt judges the quoted line, not the whole meeting.", count: c.same.before },
            { name: "Helm Verifier", note: "A second AI reads the whole meeting.", count: c.same.verifier, helm: true },
          ]}
        />
        <p className="mt-4 text-xs text-slate-400">
          Correct items wrongly doubted: rules {c.same.false_alarms.rules} of {c.same.right}, rules + Enkrypt {c.same.false_alarms.before} of {c.same.right}, Helm Verifier {c.same.false_alarms.verifier} of {c.same.right}.
        </p>
      </section>

      <section className="mt-10 border-t border-slate-800 pt-6">
        <h2 className="font-display text-lg font-semibold text-white">What kind of mistakes, in which language</h2>
        <p className="mb-4 mt-1 text-sm text-slate-400">Helm Verifier, all {c.meetings} meetings.</p>
        <div className="grid gap-8 sm:grid-cols-2">
          {[
            { head: "Mistake", rows: MISTAKES.map(([k, label]) => [label, (c.verifier.by_mistake as Record<string, Count>)[k]] as const) },
            { head: "Language", rows: Object.entries(c.verifier.by_language as Record<string, Count>) },
          ].map((t) => (
            <table key={t.head} className="w-full self-start text-sm">
              <thead>
                <tr className="border-b border-slate-700 text-left text-slate-400">
                  <th scope="col" className="py-2 font-medium">{t.head}</th>
                  <th scope="col" className="py-2 text-right font-medium">Caught</th>
                </tr>
              </thead>
              <tbody>
                {t.rows.map(([label, v]) => (
                  <tr key={label} className="border-b border-slate-800">
                    <th scope="row" className="py-2 text-left font-normal text-slate-200">{label}</th>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-200">{v.caught} of {v.of}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      </section>

      <section className="mt-10 border-t border-slate-800 pt-6">
        <h2 className="font-display text-lg font-semibold text-white">How well Helm takes notes</h2>
        <p className="mb-5 mt-1 text-sm text-slate-400">Helm&apos;s own notes from {n.meetings} meetings, compared with a list of what was agreed in each. AI wrote these meetings and lists.</p>
        <dl className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          {([["Tasks and decisions found", n.found, n.agreed], ["Right person", n.owner_right, n.owners], ["Right deadline", n.deadline_right, n.deadlines]] as const).map(([label, a, b]) => (
            <div key={label}>
              <dt className="text-sm text-slate-400">{label}</dt>
              <dd className="mt-1 font-display text-3xl font-semibold text-white">{Math.round((100 * a) / b)}%</dd>
              <dd className="text-xs text-slate-400">{a} of {b}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-8 font-display text-base font-semibold text-white">On real recorded meetings</h3>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
          Helm found <strong className="text-white">{r.found} of the {r.tasks} tasks</strong> that people had written down for {r.meetings} real meetings, and named the right person for {r.right_person} of the {r.named} it found that belong to someone.
          It also wrote down many smaller points those lists leave out. An AI compared the lists, and every mark is in the project.
        </p>
        <p className="mt-2 text-xs text-slate-400">
          Meetings: <a className="underline hover:text-slate-200" href="https://groups.inf.ed.ac.uk/ami/corpus/">AMI Meeting Corpus</a>, CC BY 4.0. In English, about 20 to 33 minutes each. Most are design teams playing set roles. Helm read the corpus transcripts, not the audio.
        </p>
      </section>

      <section className="mt-10 border-t border-slate-800 pt-6 text-sm leading-relaxed text-slate-300">
        <h2 className="font-display text-lg font-semibold text-white">How far to trust these numbers</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Except for the real recorded ones, the meetings were written by AI, and we planted the mistakes. Real meetings are messier, so expect lower scores.</li>
          <li>We kept only items that a second AI also agreed with, which removed some confusing ones.</li>
          <li>These {c.meetings} meetings were never used to improve the checker. Ten others were.</li>
          <li>Last measured on {results.measured}. The test code is in the project.</li>
        </ul>
      </section>
    </div>
  );
}
