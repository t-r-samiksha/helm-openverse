import GenerateBriefButton from "./GenerateBriefButton";
import { briefLines } from "@/lib/brief-lines";

/** Shows the generated project brief with a generate/regenerate button. */
export default function ProjectBriefView({
  brief,
  loading,
  onGenerate,
}: {
  brief: string | null;
  loading: boolean;
  onGenerate: () => void;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      {brief ? (
        <div className="space-y-1.5 text-sm leading-relaxed text-slate-200">
          {briefLines(brief).map((l, i) =>
            l.kind === "heading" ? (
              <h3 key={i} className="pt-3 text-base font-semibold text-white first:pt-0">{l.text}</h3>
            ) : (
              <p key={i} className={l.kind === "bullet" ? "ml-4 list-item list-disc" : ""}>{l.text}</p>
            )
          )}
        </div>
      ) : (
        <p className="text-sm text-slate-500">No brief generated yet.</p>
      )}
      <div className="mt-4">
        <GenerateBriefButton loading={loading} onGenerate={onGenerate} />
      </div>
    </div>
  );
}
