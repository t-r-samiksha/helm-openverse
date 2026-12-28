/**
 * Blockers that keep coming back: the same thing holding up work in more than
 * one meeting. Two blockers are the same if they point at the same task, or if
 * their wording means the same (embedding similarity).
 */
export type BlockedItem = {
  id: string;
  text: string;
  owner: string | null;
  hints: string[];
  depends_on: string[];
  meeting_id: string;
  meeting_title: string;
};
export type RecurringBlocker = { blocker: string; tasks: string[]; meetings: string[]; owners: string[] };

const cosine = (a: number[], b: number[]) => {
  let dot = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return x && y ? dot / Math.sqrt(x * y) : 0;
};

/** vectors: one per hint, in item order. Most-repeated blocker first. */
export function recurringBlockers(items: BlockedItem[], vectors: number[][], same = 0.8): RecurringBlocker[] {
  const waits = items.flatMap((item) => item.hints.map((hint) => ({ item, hint })));
  const groups: { members: number[] }[] = [];
  waits.forEach((w, i) => {
    // Compare with a group's first member, so groups can't drift from topic to topic.
    const home = groups.find(({ members: [first] }) => {
      const f = waits[first];
      const sameTask = w.item.hints.length === 1 && f.item.hints.length === 1 && w.item.depends_on.some((d) => f.item.depends_on.includes(d));
      return sameTask || cosine(vectors[i], vectors[first]) >= same;
    });
    if (home) home.members.push(i);
    else groups.push({ members: [i] });
  });
  const unique = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];
  return groups
    .map(({ members }) => members.map((i) => waits[i]))
    .filter((g) => new Set(g.map((w) => w.item.meeting_id)).size >= 2)
    .map((g) => ({
      blocker: g[0].hint,
      tasks: unique(g.map((w) => w.item.text)),
      meetings: [...new Map(g.map((w) => [w.item.meeting_id, w.item.meeting_title])).values()],
      owners: unique(g.map((w) => w.item.owner)),
    }))
    .sort((a, b) => b.meetings.length - a.meetings.length || b.tasks.length - a.tasks.length);
}
