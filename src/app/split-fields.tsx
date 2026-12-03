"use client";

import { createContext, useContext, useId } from "react";
import type { PickCategory, TransactionSplit } from "@/lib/budget/types";
import { MAX_SPLITS, readSplits, type SplitInput } from "@/lib/budget/splits";
import { CategoryOptions } from "./category-options";

// Splitting a transaction into parts, inside its edit panel. Each part has an
// amount and one of your categories; what the parts don't cover (the rest)
// stays in the transaction's own category.
//
// `onSplit` replaces saving to the database; the demo wraps its pages in
// SplitsProvider to keep splits in the page only.

type Splits = { onSplit?: (transactionId: string, splits: TransactionSplit[]) => void };

const SplitsContext = createContext<Splits>({});

export function SplitsProvider({
  onSplit,
  children,
}: {
  onSplit: (transactionId: string, splits: TransactionSplit[]) => void;
  children: React.ReactNode;
}) {
  return <SplitsContext.Provider value={{ onSplit }}>{children}</SplitsContext.Provider>;
}

export function useSplits() {
  return useContext(SplitsContext);
}

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// Saved parts as the rows the panel edits: dollars without a sign.
export function splitInputs(splits: TransactionSplit[] | undefined): SplitInput[] {
  return (splits ?? []).map((s) => ({ amount: Math.abs(s.amount).toFixed(2), categoryId: s.categoryId }));
}

// True when the rows say something other than the saved parts.
export function splitsChanged(amount: number, saved: TransactionSplit[] | undefined, rows: SplitInput[], categories: PickCategory[]) {
  const ids = new Set(categories.map((c) => c.id));
  const parts = readSplits({ amount }, rows, (id) => ids.has(id));
  if (typeof parts === "string") return true;
  const key = (list: TransactionSplit[]) => JSON.stringify(list.map((s) => [s.categoryId, Math.round(s.amount * 100)]));
  return key(parts) !== key(saved ?? []);
}

// What the typed rows leave for the transaction's own category, in dollars
// without a sign; below 0 when the parts add up to more than the transaction.
function restOf(amount: number, rows: SplitInput[]) {
  const typed = rows.reduce((sum, r) => {
    const n = Number(String(r.amount).replace(/[$,\s]/g, ""));
    return sum + (Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0);
  }, 0);
  return (Math.round(Math.abs(amount) * 100) - typed) / 100;
}

export function SplitFields({
  transactionId,
  amount,
  rows,
  onChange,
  categories,
  restName,
}: {
  transactionId: string;
  amount: number;
  rows: SplitInput[];
  onChange: (rows: SplitInput[]) => void;
  categories: PickCategory[];
  restName: string; // the category the rest stays in
}) {
  const headingId = useId();
  const rest = restOf(amount, rows);
  const update = (i: number, change: Partial<SplitInput>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...change } : r)));

  return (
    <section aria-labelledby={headingId} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={headingId} className="text-sm font-medium text-white/70">
          Split
        </h3>
        <button
          type="button"
          onClick={() => onChange([])}
          className="pressable rounded-lg px-2 py-1 text-sm text-white/55 hover:bg-white/[0.05] hover:text-white/80"
        >
          Remove split
        </button>
      </div>

      <ul className="mt-2 space-y-2">
        {rows.map((row, i) => (
          <li key={i} className="flex items-center gap-2">
            <label className="sr-only" htmlFor={`split-amount-${transactionId}-${i}`}>
              Part {i + 1} amount
            </label>
            <div className="relative w-[7.5rem] shrink-0">
              <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/45">
                $
              </span>
              <input
                id={`split-amount-${transactionId}-${i}`}
                value={row.amount}
                onChange={(e) => update(i, { amount: e.target.value })}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                className="field tabular-nums"
                style={{ backgroundImage: "none", paddingLeft: "1.6rem", paddingRight: "0.75rem" }}
              />
            </div>
            <label className="sr-only" htmlFor={`split-category-${transactionId}-${i}`}>
              Part {i + 1} category
            </label>
            <select
              id={`split-category-${transactionId}-${i}`}
              value={row.categoryId}
              onChange={(e) => update(i, { categoryId: e.target.value })}
              className="field min-w-0 flex-1"
            >
              <option value="">Category…</option>
              <CategoryOptions categories={categories} newIncome={false} />
            </select>
            <button
              type="button"
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
              aria-label={`Remove part ${i + 1}`}
              className="pressable flex h-11 w-9 shrink-0 items-center justify-center rounded-xl text-xl text-white/45 hover:bg-white/[0.06] hover:text-white/80"
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      {rows.length < MAX_SPLITS ? (
        <button
          type="button"
          onClick={() => onChange([...rows, { amount: "", categoryId: "" }])}
          className="pressable mt-2 rounded-lg px-2 py-1.5 text-sm font-medium text-emerald-400 hover:bg-white/[0.05]"
        >
          + Add a part
        </button>
      ) : null}

      <p aria-live="polite" className={`mt-2 border-t border-white/[0.07] pt-2 text-sm ${rest < 0 ? "text-rose-400" : "text-white/60"}`}>
        {rest < 0 ? (
          <>The parts are {money.format(-rest)} more than this transaction.</>
        ) : (
          <>
            The rest, <span className="tabular-nums font-medium text-white/85">{money.format(rest)}</span>, stays in {restName}.
          </>
        )}
      </p>
    </section>
  );
}
