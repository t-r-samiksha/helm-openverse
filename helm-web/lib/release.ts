export type WaitingItem = { id: string; text: string; owner: string | null; status: string; depends_on: string[] | null };

/** Blocked tasks that were waiting on `doneId` and now have nothing left to wait for. */
export function releasedBy(doneId: string, items: WaitingItem[]): WaitingItem[] {
  const status = new Map(items.map((i) => [i.id, i.id === doneId ? "done" : i.status]));
  return items.filter(
    (i) =>
      i.status === "blocked" &&
      (i.depends_on ?? []).includes(doneId) &&
      // A dependency that was deleted can't hold anything up.
      (i.depends_on ?? []).every((id) => (status.get(id) ?? "done") === "done")
  );
}
