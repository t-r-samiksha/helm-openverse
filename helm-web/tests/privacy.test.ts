import test from "node:test";
import assert from "node:assert/strict";
import { redactPII } from "../lib/privacy.ts";
import { parts } from "../lib/safety.ts";

test("personal details are hidden", () => {
  for (const [text, label] of [
    ["call me on 9876543210", "PHONE"], ["it's 98765 43210", "PHONE"], ["+91 98765-43210 da", "PHONE"], ["PAN is ABCDE1234F", "PAN"],
    ["Aadhaar 1234 5678 9012", "AADHAAR"], ["card 4111 1111 1111 1111", "CARD"], ["mail rahul.v@college.ac.in please", "EMAIL"],
    ["pay to rahul99@okhdfcbank", "UPI"], ["account number 123456789012", "ACCOUNT"], ["IFSC HDFC0001234", "IFSC"],
  ]) {
    const r = redactPII(text);
    assert.equal(r.count, 1, text);
    assert.match(r.redacted, new RegExp(`\\[REDACTED_${label}\\]`), text);
  }
});
test("dates, times, money and names stay", () => {
  const t = "[00:15] Priya: ₹5,00,000 or 50000 rupees by 2026-12-28 at 10:30, budget 1200000, meet @ 5, room 204. Rahul: 2 lakh.";
  assert.deepEqual(redactPII(t), { redacted: t, count: 0 });
});
test("long transcripts are split with nothing lost", () => {
  const t = Array.from({ length: 9000 }, (_, i) => i).join(" ");
  const p = parts(t);
  assert.ok(p.length > 1 && t.endsWith(p.at(-1)!.slice(-50)));
  assert.equal(p.reduce((s, x, i) => s + (i ? x.slice(500) : x), ""), t);
  assert.deepEqual(parts("hi"), ["hi"]);
});
