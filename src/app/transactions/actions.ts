"use server";

import { revalidatePath } from "next/cache";
import { requireTwoFactorUser } from "@/lib/auth";
import { incomeCategory } from "@/lib/budget/income-category";
import { NEW_INCOME } from "./new-income";
import { MAX_SPLITS, readSplits, type SplitInput } from "@/lib/budget/splits";
import { chosenDate, readTransactionDate } from "@/lib/budget/transaction-date";
import { easternToday } from "@/lib/dates";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MoveResult = { ok: boolean; message?: string };

// Puts one transaction in one of your categories. An empty category sends it
// back to sorting by your bank's category.
export async function setTransactionCategory(transactionId: string, categoryId: string): Promise<MoveResult> {
  const { supabase } = await requireTwoFactorUser();
  if (!UUID.test(transactionId)) return { ok: false, message: "That transaction couldn't be found." };
  if (categoryId === NEW_INCOME) {
    const found = await incomeCategory(supabase);
    if (!found) return { ok: false, message: "Couldn't make an Income category. Try again." };
    categoryId = found;
  }
  if (categoryId !== "" && !UUID.test(categoryId)) return { ok: false, message: "Pick one of your categories." };

  // Row-level security only lets you change your own transaction, and the
  // table only accepts a category that is also yours.
  const { data, error } = await supabase
    .from("transactions")
    .update({ category_id: categoryId || null })
    .eq("id", transactionId)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("Moving a transaction failed:", error.message);
    return { ok: false, message: "Couldn't move it. Try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

// Marks transactions reviewed, which takes them off "Pending to review".
export async function markReviewed(transactionIds: string[]): Promise<MoveResult> {
  const { supabase } = await requireTwoFactorUser();
  const ids = [...new Set(transactionIds)];
  if (!ids.length || ids.length > 500 || !ids.every((id) => UUID.test(id))) {
    return { ok: false, message: "Those transactions couldn't be found." };
  }

  // Row-level security only lets you change your own transactions.
  const { error } = await supabase
    .from("transactions")
    .update({ reviewed_at: new Date().toISOString() })
    .in("id", ids)
    .is("reviewed_at", null);
  if (error) {
    console.error("Marking transactions reviewed failed:", error.message);
    return { ok: false, message: "Couldn't mark it reviewed. Try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

// Puts reviewed transactions back under "Pending to review".
export async function markToReview(transactionIds: string[]): Promise<MoveResult> {
  const { supabase } = await requireTwoFactorUser();
  const ids = [...new Set(transactionIds)];
  if (!ids.length || ids.length > 500 || !ids.every((id) => UUID.test(id))) {
    return { ok: false, message: "Those transactions couldn't be found." };
  }

  // Row-level security only lets you change your own transactions.
  const { error } = await supabase
    .from("transactions")
    .update({ reviewed_at: null })
    .in("id", ids)
    .not("reviewed_at", "is", null);
  if (error) {
    console.error("Moving transactions back to review failed:", error.message);
    return { ok: false, message: "Couldn't move it back to To review. Try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

// Splits one transaction into parts in your categories, replacing any parts
// it had; no parts un-splits it. What the parts don't cover stays in the
// transaction's own category.
export async function setTransactionSplits(transactionId: string, inputs: SplitInput[]): Promise<MoveResult> {
  const { supabase } = await requireTwoFactorUser();
  if (!UUID.test(transactionId)) return { ok: false, message: "That transaction couldn't be found." };
  if (!Array.isArray(inputs) || inputs.length > MAX_SPLITS * 2) return { ok: false, message: "Those parts couldn't be read." };

  // Row-level security limits both reads to your own rows.
  const [transaction, categories] = await Promise.all([
    supabase.from("transactions").select("amount").eq("id", transactionId).maybeSingle(),
    supabase.from("categories").select("id"),
  ]);
  if (transaction.error || categories.error) {
    console.error("Reading a transaction to split failed:", (transaction.error ?? categories.error)?.message);
    return { ok: false, message: "Couldn't split it. Try again." };
  }
  if (!transaction.data) return { ok: false, message: "That transaction couldn't be found." };

  const yours = new Set((categories.data ?? []).map((c) => c.id));
  const parts = readSplits({ amount: Number(transaction.data.amount) }, inputs, (id) => yours.has(id));
  if (typeof parts === "string") return { ok: false, message: parts };

  // One database call swaps the old parts for the new ones and checks them
  // again against the transaction.
  const { error } = await supabase.rpc("set_transaction_splits", {
    p_transaction_id: transactionId,
    p_parts: parts.map((p) => ({ category_id: p.categoryId, amount: p.amount })),
  });
  if (error) {
    console.error("Splitting a transaction failed:", error.message);
    return { ok: false, message: "Couldn't split it. Try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

// Moves one transaction to another date, which also moves it to that day's
// month in your budgets. Picking the date it came with goes back to its
// bank's date. The database keeps your date when a bank or Apple Wallet
// update comes in, and when a pending bank charge posts.
export async function setTransactionDate(transactionId: string, date: string): Promise<MoveResult> {
  const { supabase } = await requireTwoFactorUser();
  if (!UUID.test(transactionId)) return { ok: false, message: "That transaction couldn't be found." };
  const picked = readTransactionDate(date, easternToday());
  if (!picked.ok) return { ok: false, message: picked.message };

  // Row-level security limits the read and the change to your own rows.
  const { data: row, error: readError } = await supabase
    .from("transactions")
    .select("posted_on, source_posted_on")
    .eq("id", transactionId)
    .maybeSingle();
  if (readError) {
    console.error("Reading a transaction to change its date failed:", readError.message);
    return { ok: false, message: "Couldn't change the date. Try again." };
  }
  if (!row) return { ok: false, message: "That transaction couldn't be found." };

  const chosen = chosenDate(picked.date, { postedOn: row.posted_on, originalPostedOn: row.source_posted_on });
  const { data, error } = await supabase
    .from("transactions")
    .update({ chosen_posted_on: chosen })
    .eq("id", transactionId)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("Changing a transaction's date failed:", error.message);
    return { ok: false, message: "Couldn't change the date. Try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
