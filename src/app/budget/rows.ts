import type { BudgetData, Transaction } from "@/lib/budget/types";
import { amountInCategory, transactionParts } from "@/lib/budget/splits";
import type { RowTransaction } from "../transaction-row";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function formatDay(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

// Turns transactions into rows for TransactionRow. The grey line under each
// one names its date or category (whichever the page doesn't already show)
// and its account.
// "both" names the date and the category, for lists that mix days.
// A split transaction names each of its parts' categories. Given
// `inCategory`, a split one shows only the part in that category, with the
// whole amount in the grey line.
export function toRows(
  data: BudgetData,
  transactions: Transaction[],
  show: "date" | "category" | "both",
  opts: { inCategory?: string } = {},
): RowTransaction[] {
  const categories = new Map(data.categories.map((c) => [c.id, c]));
  const accounts = new Map(data.accounts.map((a) => [a.id, a.mask ? `${a.name} ···${a.mask}` : a.name]));
  const goals = new Map((data.goals ?? []).map((g) => [g.id, g.name]));
  return transactions.map((t) => {
    const category = t.categoryId ? categories.get(t.categoryId) : undefined;
    const split = Boolean(t.splits?.length);
    const partNames = [
      ...new Set(transactionParts(t).map((p) => (p.categoryId ? categories.get(p.categoryId)?.name.trim() : undefined) ?? "Uncategorized")),
    ];
    const categoryName = split ? `Split: ${partNames.join(", ")}` : (category?.name.trim() ?? "Uncategorized");
    const part = split && opts.inCategory ? amountInCategory(t, opts.inCategory) : null;
    const first =
      show === "date" ? formatDay(t.postedOn) : show === "category" ? categoryName : `${formatDay(t.postedOn)} · ${categoryName}`;
    return {
      id: t.id,
      description: t.description,
      amount: t.amount,
      shownAmount: part ?? undefined,
      pending: t.pending,
      postedOn: t.postedOn,
      originalPostedOn: t.originalPostedOn ?? null,
      detail: [
        part !== null ? `Part of ${money.format(t.amount)}` : null,
        first,
        accounts.get(t.accountId),
        t.goalId && goals.has(t.goalId) ? `Goal: ${goals.get(t.goalId)}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      color: category?.color ?? "#6b7280",
      categoryId: t.chosenCategoryId ?? null,
      reviewed: t.reviewed !== false,
      goalId: t.goalId ?? null,
      categoryName: category?.name.trim() ?? "Uncategorized",
      splits: t.splits ?? [],
    };
  });
}
