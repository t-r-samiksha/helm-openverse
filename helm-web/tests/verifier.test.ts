import test from "node:test";
import assert from "node:assert/strict";
import { capTrust, readVerdicts } from "../lib/verifier.ts";

test("a reply missing its last bracket still counts", () => {
  const r = readVerdicts('{"1":{"verdict":"supported"},"2":{"verdict":"wrong_owner","why":"Ravi {not Asha} said \\"I\'ll do it\\"","fix":"Ravi will do it.","owner":"Ravi"}', 3);
  assert.equal(r[0]?.verdict, "supported");
  assert.deepEqual(r[1], { verdict: "wrong_owner", why: 'Ravi {not Asha} said "I\'ll do it"', fix: "Ravi will do it.", owner: "Ravi" });
  assert.equal(r[2], null);
});
test("unknown verdicts and junk are unchecked, not approved", () => {
  assert.deepEqual(readVerdicts('{"1":{"verdict":"great"}}', 1), [null]);
  assert.deepEqual(readVerdicts("Sorry, I can't", 2), [null, null]);
});
test("the verifier can lower trust but never raise it", () => {
  const v = (verdict: "supported" | "wrong_amount" | "invented") => ({ verdict, why: null, fix: null });
  assert.equal(capTrust(0.7, v("supported")), 0.7);
  assert.equal(capTrust(0.9, v("wrong_amount")), 0.65);
  assert.equal(capTrust(0.9, v("invented")), 0.3);
  assert.equal(capTrust(0.9, null), 0.9);
});
