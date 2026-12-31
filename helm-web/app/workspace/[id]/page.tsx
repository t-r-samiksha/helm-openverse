"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { FileText } from "lucide-react";
import { apiFetch } from "@/app/lib/apiFetch";
import { briefLines } from "@/lib/brief-lines";
import { supabase } from "@/lib/supabase";
import { btn, Empty, Loading, Page, Problem, Toast } from "../../components/ui";
import DocumentUploadButton from "../../components/workspace/DocumentUploadButton";

type Doc = { id: string; name: string; file_url: string };

/** Everything a newcomer needs to know, written from the meetings. */
export default function BriefPage() {
  const id = useParams().id as string;
  const [name, setName] = useState<string | null>(null);
  const [brief, setBrief] = useState<string | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [writing, setWriting] = useState(false);
  const [problem, setProblem] = useState("");
  const fail = (text: string) => { setProblem(text); setTimeout(() => setProblem(""), 5000); };

  const loadDocs = () => apiFetch(`/api/projects/${id}/documents`).then((r) => r.json()).then((d) => setDocs(d.documents ?? [])).catch(() => {});
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("projects").select("name").eq("id", id).single();
      if (!data) return setState("missing");
      setName(data.name);
      const saved = await apiFetch(`/api/projects/${id}/brief`).then((r) => r.json()).catch(() => null);
      if (typeof saved?.brief === "string") setBrief(saved.brief);
      await apiFetch(`/api/projects/${id}/documents`).then((r) => r.json()).then((d) => setDocs(d.documents ?? [])).catch(() => {});
      setState("ready");
    })();
  }, [id]);

  async function write() {
    setWriting(true);
    try {
      const res = await apiFetch(`/api/projects/${id}/brief`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.brief) throw new Error(data.error);
      setBrief(data.brief);
    } catch (e) {
      fail(e instanceof Error && e.message ? e.message : "Could not write the brief. Please try again.");
    } finally {
      setWriting(false);
    }
  }

  const button = <button onClick={write} disabled={writing} className={brief ? btn.second : btn.primary}>{writing ? "Writing the brief..." : brief ? "Write it again" : "Write the brief"}</button>;
  return (
    <Page title="Project brief" back={{ href: "/reports", label: "Reports" }} intro={`Where ${name ?? "the project"} stands, for anyone who just joined.`} actions={brief && button}>
      {state === "loading" ? <Loading /> : state === "missing" ? <Problem>This project does not exist, or you are not in it.</Problem> : (
        <div className="grid items-start gap-x-12 gap-y-10 md:grid-cols-[1fr_16rem]">
          {brief ? (
            <article className="max-w-[68ch] space-y-2 text-lg leading-relaxed text-ink-2">
              {briefLines(brief).map((l, i) => l.kind === "heading"
                ? <h2 key={i} className="pt-5 text-xl font-semibold text-ink first:pt-0">{l.text}</h2>
                : <p key={i} className={l.kind === "bullet" ? "ml-5 list-item list-disc" : ""}>{l.text}</p>)}
            </article>
          ) : <Empty title="No brief yet" action={button}>Helm reads every meeting, task and decision and sums up the project on one page.</Empty>}
          <aside className="rounded-2xl bg-panel p-5">
            <h2 className="font-semibold text-ink">Documents</h2>
            <p className="text-sm text-soft">Helm also reads these when you ask it something.</p>
            <ul className="my-3 space-y-2">
              {docs.map((d) => <li key={d.id}><a href={d.file_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-ink hover:underline"><FileText size={16} className="shrink-0 text-soft" aria-hidden /><span className="truncate">{d.name}</span></a></li>)}
            </ul>
            <DocumentUploadButton projectId={id} onUploaded={loadDocs} onError={fail} />
          </aside>
        </div>
      )}
      {problem && <Toast kind="err">{problem}</Toast>}
    </Page>
  );
}
