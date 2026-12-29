import test from "node:test";
import assert from "node:assert/strict";
import { releasedBy, type WaitingItem } from "../lib/release.ts";

const t = (id: string, status: string, depends_on: string[] | null = null): WaitingItem => ({ id, text: id, owner: null, status, depends_on });

test("finishing a task frees only what has nothing left to wait for", () => {
  const items = [t("a", "open"), t("b", "open"), t("one", "blocked", ["a"]), t("both", "blocked", ["a", "b"]), t("other", "blocked", ["b"]), t("plain", "blocked"), t("closed", "done", ["a"])];
  assert.deepEqual(releasedBy("a", items).map((i) => i.id), ["one"]);
  const later = items.map((i) => (i.id === "a" ? { ...i, status: "done" } : i));
  assert.deepEqual(releasedBy("b", later).map((i) => i.id), ["both", "other"]);
  assert.deepEqual(releasedBy("a", [t("a", "done"), t("x", "blocked", ["a", "deleted"])]).map((i) => i.id), ["x"]);
});
