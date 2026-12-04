// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { chosenDate, readTransactionDate } from "./transaction-date.ts";

const today = "2026-12-04";

test("a real day up to today is accepted", () => {
  assert.deepEqual(readTransactionDate("2026-11-28", today), { ok: true, date: "2026-11-28" });
  assert.deepEqual(readTransactionDate(today, today), { ok: true, date: today });
});

test("says what's wrong with a date", () => {
  assert.deepEqual(readTransactionDate("", today), { ok: false, message: "Pick a date." });
  assert.deepEqual(readTransactionDate("2026-02-30", today), { ok: false, message: "Pick a date." });
  assert.deepEqual(readTransactionDate("11/28/2026", today), { ok: false, message: "Pick a date." });
  assert.deepEqual(readTransactionDate(42, today), { ok: false, message: "Pick a date." });
  assert.deepEqual(readTransactionDate("2026-12-05", today), { ok: false, message: "The date can't be in the future." });
  assert.deepEqual(readTransactionDate("1999-12-31", today), { ok: false, message: "Pick a date in 2000 or later." });
});

test("picking the date it came with goes back to following the bank", () => {
  // Never changed: a new date is saved, its own date is not.
  assert.equal(chosenDate("2026-11-28", { postedOn: "2026-12-01" }), "2026-11-28");
  assert.equal(chosenDate("2026-12-01", { postedOn: "2026-12-01" }), null);
  // Already changed: the original date clears your choice.
  assert.equal(chosenDate("2026-12-01", { postedOn: "2026-11-28", originalPostedOn: "2026-12-01" }), null);
  assert.equal(chosenDate("2026-11-20", { postedOn: "2026-11-28", originalPostedOn: "2026-12-01" }), "2026-11-20");
});
