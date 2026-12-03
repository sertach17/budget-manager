import type { Transaction, TransactionSplit } from "./types.ts";

// Split transactions: one transaction shared across several categories, like
// a store run that was part groceries and part household.
//
// A transaction keeps its own category. Each split is an extra part in
// another category, and whatever the parts don't cover (the rest) stays in
// the transaction's own category. The same math runs on the signed-in site,
// in the demo and for agents.

const cents = (n: number) => Math.round(n * 100);
const round = (n: number) => cents(n) / 100;

export type TransactionPart = {
  categoryId: string | null;
  amount: number; // same sign as the transaction
  split: boolean; // false for the rest, left in the transaction's own category
};

export function isSplit(t: Transaction): boolean {
  return Boolean(t.splits?.length);
}

// What the parts leave in the transaction's own category.
export function splitRest(t: Pick<Transaction, "amount" | "splits">): number {
  const parts = (t.splits ?? []).reduce((sum, s) => sum + cents(s.amount), 0);
  return (cents(t.amount) - parts) / 100;
}

// The pieces a transaction counts as in the budget: its parts, then the rest
// in its own category (left out when nothing is left). A transaction that
// isn't split is one piece.
export function transactionParts(t: Transaction): TransactionPart[] {
  if (!t.splits?.length) return [{ categoryId: t.categoryId, amount: t.amount, split: false }];
  const parts: TransactionPart[] = t.splits.map((s) => ({ categoryId: s.categoryId, amount: s.amount, split: true }));
  const rest = splitRest(t);
  if (rest !== 0) parts.push({ categoryId: t.categoryId, amount: rest, split: false });
  return parts;
}

// How much of a transaction lands in one category, or null if none does.
export function amountInCategory(t: Transaction, categoryId: string): number | null {
  let found = false;
  let total = 0;
  for (const p of transactionParts(t)) {
    if (p.categoryId !== categoryId) continue;
    found = true;
    total += cents(p.amount);
  }
  return found ? total / 100 : null;
}

export function inCategory(t: Transaction, categoryId: string): boolean {
  return transactionParts(t).some((p) => p.categoryId === categoryId);
}

// One part as typed in the split panel: a dollar amount without a sign, and
// one of your categories.
export type SplitInput = { amount: string; categoryId: string };

export const MAX_SPLITS = 20;

// Checks typed parts against the transaction and gives them back with the
// transaction's sign, or a message saying what to fix. Empty rows (no amount
// and no category) are skipped.
export function readSplits(
  t: Pick<Transaction, "amount">,
  inputs: SplitInput[],
  isCategory: (id: string) => boolean,
): TransactionSplit[] | string {
  const sign = t.amount < 0 ? -1 : 1;
  const parts: TransactionSplit[] = [];
  for (const input of inputs) {
    const text = String(input.amount ?? "").replace(/[$,\s]/g, "");
    const categoryId = String(input.categoryId ?? "");
    if (!text && !categoryId) continue;
    if (!/^\d+(\.\d{1,2})?$/.test(text) && !/^\.\d{1,2}$/.test(text)) return "Type each part as an amount, like 12.50.";
    const amount = Number(text);
    if (amount <= 0) return "Each part needs an amount above $0.";
    if (!categoryId) return "Pick a category for each part.";
    if (!isCategory(categoryId)) return "Pick one of your categories for each part.";
    parts.push({ categoryId, amount: round(sign * amount) });
  }
  if (parts.length > MAX_SPLITS) return `A transaction can have up to ${MAX_SPLITS} parts.`;
  if (t.amount === 0 && parts.length) return "A $0 transaction can't be split.";
  const total = parts.reduce((sum, p) => sum + cents(p.amount), 0);
  if (Math.abs(total) > Math.abs(cents(t.amount))) return "The parts add up to more than the transaction.";
  return parts;
}
