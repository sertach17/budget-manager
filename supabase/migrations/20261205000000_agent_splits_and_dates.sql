-- Connected AI agents: see split parts, split transactions, change dates.
--
-- 1. Reading parts. 20261203000000_transaction_splits.sql gave
--    transaction_splits the plain "Require two-factor" rule (aal2 only). An
--    agent's sign-in is always aal1; it counts as two-factor only through
--    agent_approved(), which 20261116030000_agent_approvals.sql added to every
--    older table's rule. So row-level security quietly hid every part from
--    agents: they saw a split transaction as one charge in one category, and
--    budget months without the parts, while the website showed the split.
--    The table now gets the same rule as transactions.
--
-- 2. Splitting. Agents may change a transaction's parts, but only through
--    set_transaction_splits(), which checks them. The function marks its own
--    transaction (app.agent_splitting), and the agent rules on the table let
--    an agent add or remove parts only while that mark is on. A direct
--    insert, update or delete of a part by an agent is still refused. Agents
--    still never delete a transaction or anything else.
--
-- 3. Dates. agent_column_limits() now lets an agent set chosen_posted_on,
--    the date you picked (see 20261204000000_transaction_dates.sql). The
--    keep_chosen_date trigger then moves posted_on and keeps the date it came
--    with, exactly as when you change it on the website. Agents still can't
--    write posted_on or source_posted_on directly.
--
-- Run this before merging the pull request that adds the agent tools for
-- splits and dates. Vercel's Query tab needs it wrapped in one block (see
-- supabase/README.md).

-- 1. Reading parts.
alter policy "Require two-factor" on public.transaction_splits
  using ((select auth.jwt() ->> 'aal') = 'aal2' or (select public.agent_approved()))
  with check ((select auth.jwt() ->> 'aal') = 'aal2' or (select public.agent_approved()));

-- 2. Splitting.
create function public.agent_splitting() returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(current_setting('app.agent_splitting', true), '') = 'on'
$$;

alter policy "Agents never add splits" on public.transaction_splits
  with check (not (select public.is_agent()) or (select public.agent_splitting()));
alter policy "Agents never delete" on public.transaction_splits
  using (not (select public.is_agent()) or (select public.agent_splitting()));
-- "Agents never change splits" (update) stays: the function never updates.

create or replace function public.set_transaction_splits(p_transaction_id uuid, p_parts jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  total     numeric(14, 2);
  parts_sum numeric(14, 2) := 0;
  part      jsonb;
  amt       numeric(14, 2);
  i         integer := 0;
begin
  if jsonb_typeof(p_parts) is distinct from 'array' then
    raise exception 'Parts must be a list.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_parts) > 20 then
    raise exception 'A transaction can have up to 20 parts.' using errcode = '22023';
  end if;

  select t.amount into total from public.transactions t where t.id = p_transaction_id for update;
  if not found then
    raise exception 'That transaction couldn''t be found.' using errcode = 'P0002';
  end if;

  for part in select value from jsonb_array_elements(p_parts) loop
    amt := (part ->> 'amount')::numeric(14, 2);
    if amt is null or amt = 0 or sign(amt) <> sign(total) then
      raise exception 'Each part needs an amount on the same side as the transaction.' using errcode = '22023';
    end if;
    parts_sum := parts_sum + amt;
  end loop;
  if abs(parts_sum) > abs(total) then
    raise exception 'The parts add up to more than the transaction.' using errcode = '22023';
  end if;

  -- Lets an agent's parts through the table's agent rules, for this call only.
  perform set_config('app.agent_splitting', 'on', true);
  delete from public.transaction_splits s where s.transaction_id = p_transaction_id;
  for part in select value from jsonb_array_elements(p_parts) loop
    insert into public.transaction_splits (transaction_id, category_id, amount, position)
    values (p_transaction_id, (part ->> 'category_id')::uuid, (part ->> 'amount')::numeric(14, 2), i);
    i := i + 1;
  end loop;
  perform set_config('app.agent_splitting', '', true);
end
$$;

-- 3. Dates.
create or replace function public.agent_column_limits() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_agent() then
    return new;
  end if;

  if tg_table_name = 'accounts' then
    if (to_jsonb(new) - 'current_balance') is distinct from (to_jsonb(old) - 'current_balance') then
      raise exception 'An agent can only move an account''s balance.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'transactions' then
    if (to_jsonb(new) - array['category_id', 'goal_id', 'reviewed_at', 'chosen_posted_on', 'updated_at'])
       is distinct from (to_jsonb(old) - array['category_id', 'goal_id', 'reviewed_at', 'chosen_posted_on', 'updated_at']) then
      raise exception 'An agent can only change a transaction''s category, goal, date or reviewed mark.' using errcode = '42501';
    end if;
  end if;
  return new;
end
$$;
