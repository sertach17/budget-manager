// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { budgetDataFromRows, type TransactionRow } from "./from-db.ts";
import { applyTransactionFilters, DEFAULT_FILTERS } from "./filter-transactions.ts";
import { amountInCategory, inCategory, readSplits, splitRest, transactionParts } from "./splits.ts";
import { summarizeMonth } from "./summary.ts";
import type { Transaction } from "./types.ts";

const base: Transaction = {
  id: "t1",
  accountId: "a1",
  categoryId: "shopping",
  postedOn: "2026-12-02",
  description: "Big Box Store",
  merchant: null,
  amount: -120,
  pending: false,
};

test("a transaction that isn't split is one part", () => {
  assert.deepEqual(transactionParts(base), [{ categoryId: "shopping", amount: -120, split: false }]);
  assert.equal(splitRest(base), -120);
});

test("the rest of a split stays in the transaction's own category", () => {
  const t = { ...base, splits: [{ categoryId: "groceries", amount: -45.5 }, { categoryId: "kids", amount: -20.25 }] };
  assert.deepEqual(transactionParts(t), [
    { categoryId: "groceries", amount: -45.5, split: true },
    { categoryId: "kids", amount: -20.25, split: true },
    { categoryId: "shopping", amount: -54.25, split: false },
  ]);
  assert.equal(amountInCategory(t, "kids"), -20.25);
  assert.equal(amountInCategory(t, "shopping"), -54.25);
  assert.equal(amountInCategory(t, "rent"), null);
  assert.ok(inCategory(t, "groceries"));
});

test("parts that cover the whole amount leave nothing in its own category", () => {
  const t = { ...base, splits: [{ categoryId: "groceries", amount: -100 }, { categoryId: "kids", amount: -20 }] };
  assert.equal(transactionParts(t).length, 2);
  assert.ok(!inCategory(t, "shopping"));
});

test("typed parts take the transaction's sign and are checked", () => {
  const yours = (id: string) => ["groceries", "kids"].includes(id);
  assert.deepEqual(readSplits(base, [{ amount: "$45.50", categoryId: "groceries" }, { amount: "", categoryId: "" }], yours), [
    { categoryId: "groceries", amount: -45.5 },
  ]);
  assert.deepEqual(readSplits({ amount: 50 }, [{ amount: "20", categoryId: "kids" }], yours), [{ categoryId: "kids", amount: 20 }]);
  assert.match(readSplits(base, [{ amount: "130", categoryId: "groceries" }], yours) as string, /more than/);
  assert.match(readSplits(base, [{ amount: "10", categoryId: "" }], yours) as string, /category/);
  assert.match(readSplits(base, [{ amount: "10", categoryId: "rent" }], yours) as string, /your categories/);
  assert.match(readSplits(base, [{ amount: "0", categoryId: "kids" }], yours) as string, /above \$0/);
  assert.match(readSplits(base, [{ amount: "1.234", categoryId: "kids" }], yours) as string, /amount/);
  assert.deepEqual(readSplits(base, [], yours), []);
});

const row = (over: Partial<TransactionRow>): TransactionRow => ({
  id: "t1",
  account_id: "a1",
  category_id: "c-shop",
  posted_on: "2026-12-02",
  description: "BIG BOX",
  merchant: null,
  amount: "-120.00",
  pending: false,
  plaid_category: null,
  reviewed_at: "2026-12-02T12:00:00Z",
  ...over,
});
const categories = [
  { id: "c-shop", name: "Shopping", group_name: null, kind: "expense", color: null, is_excluded: false },
  { id: "c-groc", name: "Groceries", group_name: null, kind: "expense", color: null, is_excluded: false },
  { id: "c-pay", name: "Paycheck", group_name: null, kind: "income", color: null, is_excluded: false },
  { id: "c-xfer", name: "Transfers", group_name: null, kind: "transfer", color: null, is_excluded: true },
];
const accounts = [{ id: "a1", name: "Checking", institution: null, type: "checking", mask: null, current_balance: "100" }];

test("split rows from the database count in each part's budget", () => {
  const data = budgetDataFromRows({
    accounts,
    categories,
    budgets: [{ category_id: "c-groc", amount: "500" }],
    transactions: [
      row({
        transaction_splits: [
          { category_id: "c-groc", amount: "-30.00", position: 1 },
          { category_id: "c-groc", amount: "-15.00", position: 0 },
          // A part in a category that isn't loaded stays with the rest.
          { category_id: "c-gone", amount: "-5.00", position: 2 },
        ],
      }),
      // A paycheck with part of it moved to savings (a transfer).
      row({ id: "t2", category_id: "c-pay", amount: "2000", transaction_splits: [{ category_id: "c-xfer", amount: "300" }] }),
    ],
  });
  assert.deepEqual(data.transactions[0].splits, [
    { categoryId: "c-groc", amount: -15 },
    { categoryId: "c-groc", amount: -30 },
  ]);
  const summary = summarizeMonth(data, "2026-12-03");
  const spent = Object.fromEntries(summary.byCategory.map((c) => [c.category.name, c.spent]));
  assert.deepEqual(spent, { Shopping: 75, Groceries: 45 });
  assert.equal(summary.spent, 120);
  assert.equal(summary.income, 1700);
  assert.equal(summary.spentByDay.at(-1), 120);
  assert.deepEqual(summary.incomeTransactions.map((t) => t.id), ["t2"]);
});

test("a category filter finds a transaction by any of its parts", () => {
  const data = budgetDataFromRows({
    accounts,
    categories,
    budgets: [],
    transactions: [row({ transaction_splits: [{ category_id: "c-groc", amount: "-20" }] }), row({ id: "t2", category_id: "c-shop" })],
  });
  const found = applyTransactionFilters(data, data.transactions, { ...DEFAULT_FILTERS, category: "c-groc" });
  assert.deepEqual(found.map((t) => t.id), ["t1"]);
});
