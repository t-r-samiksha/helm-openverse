"use client";
import { apiFetch } from "@/app/lib/apiFetch";

import { useManagerGuard } from "../lib/useRole";

import { useEffect, useState } from "react";
import Link from "next/link";
import WeeklyReportCard, { type WeeklyReport } from "../components/reports/WeeklyReportCard";
import { PROJECT_ID } from "../lib/project";
import { btn, Empty, Loading, Page, Problem, Toast } from "../components/ui";

// Adapts a raw `reports` row (singular, as returned by GET /api/reports/weekly)
// into the shape WeeklyReportCard expects.
function adaptReport(raw: any): WeeklyReport {
  return {
    id: raw.id,
    week_start: raw.week_start,
    week_end: raw.week_end,
    meetings_count: raw.meetings_count ?? 0,
    tasks_completed: raw.tasks_completed ?? 0,
    tasks_pending: raw.tasks_pending ?? 0,
    major_decisions: raw.major_decisions ?? [],
    meeting_roi_scores: (raw.meeting_roi_scores ?? []).map((m: any) => ({
      title: m.title ?? m.meeting_title ?? "Untitled meeting",
      itemCount: m.itemCount ?? m.items_produced ?? 0,
    })),
    signals: raw.signals,
  };
}

export default function ReportsPage() {
  useManagerGuard();
  const [reports, setReports] = useState<WeeklyReport[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [problem, setProblem] = useState("");
  const fail = (text: string) => { setProblem(text); setTimeout(() => setProblem(""), 5000); };

  async function load() {
    try {
      const res = await apiFetch(`/api/reports/weekly?project_id=${PROJECT_ID}`);
      if (!res.ok) throw new Error("not ready");
      const data = await res.json();
      // The API returns the single most-recent report ({report: {...} | null}),
      // not a full history array — normalize into the array shape this page renders.
      const raw = data.reports ?? (data.report ? [data.report] : []);
      setReports(raw.map(adaptReport));
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }

  async function generate() {
    setGenerating(true);
    try {
      const res = await apiFetch("/api/reports/weekly/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_id: PROJECT_ID }),
      });
      if (res.ok) await load();
      else {
        const data = await res.json().catch(() => ({}));
        fail(data.error || "Could not write the report. Please try again.");
      }
    } catch {
      fail("Could not write the report. Please try again.");
    } finally {
      setGenerating(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const write = <button onClick={generate} disabled={generating} className={btn.primary}>{generating ? "Writing the report..." : "Write this week's report"}</button>;
  return (
    <Page title="Reports" intro="Your week in one page: what was finished, what is left and what was decided."
      actions={<><Link href={`/workspace/${PROJECT_ID}`} className={btn.second}>Project brief</Link>{!!reports?.length && write}</>}>
      {offline ? <Problem retry={load}>Could not load the reports.</Problem> : reports === null ? <Loading rows={3} /> : reports.length === 0
        ? <Empty title="No reports yet" action={write}>Helm reads this week&apos;s meetings and tasks and writes it up for you.</Empty>
        : <div className="space-y-10">{reports.map((r) => <WeeklyReportCard key={r.id} report={r} />)}</div>}
      {problem && <Toast kind="err">{problem}</Toast>}
    </Page>
  );
}
