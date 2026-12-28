/** Reads the note-taker's reply. Throws when it is not a usable list. */
export function readItems(reply: string): unknown[] {
  const [a, b] = [reply.indexOf("{"), reply.lastIndexOf("}")];
  if (a < 0 || b < a) throw new Error("The AI did not return a readable list of items. Please try again.");
  let parsed: { items?: unknown };
  try {
    parsed = JSON.parse(reply.slice(a, b + 1));
  } catch {
    throw new Error("The AI returned a broken list of items. Please try again.");
  }
  if (!Array.isArray(parsed.items)) throw new Error("The AI did not return a list of items. Please try again.");
  return parsed.items;
}

/** Tries each AI in turn until one gives a reply that can be read. */
export async function firstGood<T>(writers: (() => Promise<string>)[], read: (reply: string) => T): Promise<{ reply: string; value: T }> {
  let last: unknown = new Error("No AI is available.");
  for (const write of writers) {
    try {
      const reply = await write();
      return { reply, value: read(reply) };
    } catch (e) {
      last = e;
      console.warn("[ai] reply not usable, trying the next one:", String((e as Error)?.message ?? e).slice(0, 200));
    }
  }
  throw last;
}

export async function firstReadable(writers: (() => Promise<string>)[]): Promise<{ reply: string; items: unknown[] }> {
  const { reply, value } = await firstGood(writers, readItems);
  return { reply, items: value };
}
