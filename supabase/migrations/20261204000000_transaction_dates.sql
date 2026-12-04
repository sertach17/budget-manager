-- Change a transaction's date.
--
-- posted_on stays the one date everything reads (budgets, month totals,
-- lists, filters, agents). Two new columns let you pick a different date
-- without a bank or WalletFeed update putting the old one back:
--
--   chosen_posted_on  the date you picked, or null to use the date it came with
--   source_posted_on  the date it came with (from the bank, WalletFeed, Venmo,
--                     an upload or what you typed), kept only while you've
--                     picked another; null otherwise, when it equals posted_on
--
-- Sources keep writing posted_on as before. A trigger keeps your date in
-- posted_on and remembers theirs in source_posted_on. Clearing
-- chosen_posted_on puts the source's latest date back.
--
-- A pending Plaid charge that posts comes back as a new row; the sync copies
-- chosen_posted_on over to it (src/lib/plaid/sync.ts), the same way it copies
-- the category and review mark. A WalletFeed purchase keeps its row, so the
-- trigger alone keeps your date.
--
-- Agents can't change either column: agent_column_limits already allows them
-- only category, goal and review changes.
--
-- Run this before merging the pull request that adds date changes: the
-- site's transaction queries ask for these columns.

alter table public.transactions
  add column chosen_posted_on date check (chosen_posted_on >= date '2000-01-01'),
  add column source_posted_on date;

create function public.keep_chosen_date() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.chosen_posted_on is null then
      new.source_posted_on := null;
    else
      new.source_posted_on := coalesce(new.source_posted_on, new.posted_on);
      new.posted_on := new.chosen_posted_on;
    end if;
    return new;
  end if;

  if new.chosen_posted_on is distinct from old.chosen_posted_on then
    if new.chosen_posted_on is null then
      -- Back to the date it came with.
      new.posted_on := coalesce(old.source_posted_on, old.posted_on);
      new.source_posted_on := null;
    else
      -- You picked a date: remember the one it came with, once.
      new.source_posted_on := coalesce(old.source_posted_on, old.posted_on);
      new.posted_on := new.chosen_posted_on;
    end if;
  elsif new.chosen_posted_on is not null then
    -- A bank, WalletFeed or other update while your date stands: note its
    -- date and keep yours.
    if new.posted_on is distinct from old.posted_on then
      new.source_posted_on := new.posted_on;
    end if;
    new.posted_on := new.chosen_posted_on;
  else
    new.source_posted_on := null;
  end if;
  return new;
end
$$;

create trigger keep_chosen_date before insert or update on public.transactions
  for each row execute function public.keep_chosen_date();
