export type BriefLine = { kind: "heading" | "bullet" | "text"; text: string };

/** The AI writes briefs in Markdown. Turns that into plain lines the page can style. */
export function briefLines(markdown: string): BriefLine[] {
  const out: BriefLine[] = [];
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^([-*_])(\s*\1){2,}$/.test(line) || /^\|?[\s:|-]+\|[\s:|-]*$/.test(line)) continue;
    const plain = (s: string) => s.replace(/\*\*|__|`/g, "").replace(/(^|[\s([])\*(\S[^*]*)\*/g, "$1$2").trim();
    const heading = line.match(/^#{1,6}\s+(.*)$/) ?? line.match(/^\*\*([^*]+)\*\*:?$/);
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (heading) out.push({ kind: "heading", text: plain(heading[1]) });
    else if (bullet) out.push({ kind: "bullet", text: plain(bullet[1]) });
    else if (line.startsWith("|")) out.push({ kind: "bullet", text: plain(line.split("|").map((c) => c.trim()).filter(Boolean).join(" · ")) });
    else out.push({ kind: "text", text: plain(line) });
  }
  return out;
}
