import { readDate } from "../statements/parse.ts";

// Changing a transaction's date. The same checks run in the demo and on the
// server.
//
// The database keeps the date you picked (chosen_posted_on) apart from the
// date the transaction came with (source_posted_on), so a bank or WalletFeed
// update doesn't put the old date back. See
// supabase/migrations/20261204000000_transaction_dates.sql.

export const EARLIEST_DATE = "2000-01-01";

export type DateCheck = { ok: true; date: string } | { ok: false; message: string };

// A date from the date picker, checked: a real day, not in the future.
export function readTransactionDate(value: unknown, today: string): DateCheck {
  const date = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? readDate(value) : null;
  if (!date) return { ok: false, message: "Pick a date." };
  if (date > today) return { ok: false, message: "The date can't be in the future." };
  if (date < EARLIEST_DATE) return { ok: false, message: "Pick a date in 2000 or later." };
  return { ok: true, date };
}

// What to save as the date you chose: null when the picked date is the one
// the transaction came with, so it follows its bank's date again.
export function chosenDate(picked: string, t: { postedOn: string; originalPostedOn?: string | null }): string | null {
  return picked === (t.originalPostedOn ?? t.postedOn) ? null : picked;
}
