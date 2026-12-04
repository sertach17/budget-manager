"use client";

import { createContext, useContext } from "react";
import { EARLIEST_DATE } from "@/lib/budget/transaction-date";

// Changing a transaction's date, inside its edit panel. The new date moves it
// to that day's month in budgets and totals. A transaction whose date you
// changed shows the date it came with, and one tap puts that date back.
//
// `onRedate` replaces saving to the database; the demo wraps its pages in
// DatesProvider to keep date changes in the page only.

type Dates = { onRedate?: (transactionId: string, date: string) => void };

const DatesContext = createContext<Dates>({});

export function DatesProvider({
  onRedate,
  children,
}: {
  onRedate: (transactionId: string, date: string) => void;
  children: React.ReactNode;
}) {
  return <DatesContext.Provider value={{ onRedate }}>{children}</DatesContext.Provider>;
}

export function useDates() {
  return useContext(DatesContext);
}

function longDay(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function DateField({
  transactionId,
  value,
  onChange,
  today,
  postedOn,
  originalPostedOn,
  pending,
}: {
  transactionId: string;
  value: string;
  onChange: (date: string) => void;
  today: string; // YYYY-MM-DD, Eastern
  postedOn: string; // the date it has now
  originalPostedOn: string | null; // the date it came with, when you changed it
  pending: boolean;
}) {
  const original = originalPostedOn ?? postedOn;
  const changed = value !== original;
  return (
    <div>
      <label htmlFor={`date-${transactionId}`} className="mb-1.5 block text-sm font-medium text-white/70">
        Date
      </label>
      <input
        id={`date-${transactionId}`}
        type="date"
        value={value}
        min={EARLIEST_DATE}
        max={today}
        onChange={(e) => onChange(e.target.value)}
        className="field tabular-nums"
        style={{ colorScheme: "dark" }}
      />
      {changed ? (
        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 text-sm text-white/55">
          <span>Original date: {longDay(original)}.</span>
          <button
            type="button"
            onClick={() => onChange(original)}
            className="pressable rounded-lg px-1 py-0.5 font-medium text-emerald-400 hover:text-emerald-300"
          >
            Use original date
          </button>
        </p>
      ) : null}
      {pending && changed ? (
        <p className="mt-1 text-sm text-white/55">It&apos;s pending: your date stays when it posts.</p>
      ) : null}
    </div>
  );
}
