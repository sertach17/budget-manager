-- Split transactions: one transaction shared across several categories.
--
-- Each row here is one extra part of a transaction, in its own category.
-- Whatever the parts don't cover (the transaction's amount minus the parts)
-- stays in the transaction's own category, so the transaction row itself is
-- never changed and its money always adds up: if a bank later changes the
-- amount (a tip added when a pending charge posts), the difference lands in
-- the transaction's own category.
--
-- Parts carry the transaction's sign: below 0 for money out, above 0 for
-- money in. Deleting the transaction deletes its parts. Deleting a category
-- deletes its parts too, so that money goes back to the transaction's own
-- category instead of vanishing.
--
-- Agents can read parts but never add, change or remove them.
--
-- Run this before merging the pull request that reads parts: the site's
-- transaction queries ask for them.

-- A key the parts can point at, so a part can only belong to one of the
-- same user's transactions.
alter table public.transactions add constraint transactions_id_user_key unique (id, user_id);

create table public.transaction_splits (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id uuid not null,
  category_id    uuid not null,
  amount         numeric(14, 2) not null check (amount <> 0),
  position       smallint not null default 0 check (position between 0 and 19),
  created_at     timestamptz not null default now(),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete cascade,
  foreign key (category_id, user_id)    references public.categories (id, user_id)   on delete cascade
);

create index transaction_splits_transaction_idx on public.transaction_splits (transaction_id);
create index transaction_splits_category_idx    on public.transaction_splits (category_id);

alter table public.transaction_splits enable row level security;
revoke all on public.transaction_splits from anon;

create policy "Own transaction splits" on public.transaction_splits
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Require two-factor" on public.transaction_splits as restrictive
  for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2')
  with check ((select auth.jwt() ->> 'aal') = 'aal2');

create policy "Agents only while connected" on public.transaction_splits as restrictive
  for all to authenticated
  using ((select public.agent_still_connected()))
  with check ((select public.agent_still_connected()));

create policy "Agents never add splits" on public.transaction_splits as restrictive
  for insert to authenticated
  with check (not (select public.is_agent()));

create policy "Agents never change splits" on public.transaction_splits as restrictive
  for update to authenticated
  using (not (select public.is_agent()));

create policy "Agents never delete" on public.transaction_splits as restrictive
  for delete to authenticated
  using (not (select public.is_agent()));

-- Replaces a transaction's parts in one step. `parts` is a JSON list like
-- [{"category_id": "…", "amount": -12.50}, …]; an empty list un-splits it.
-- Runs as the caller, so row-level security still decides what they can
-- touch. Each part must have the transaction's sign, and the parts together
-- can't be more than the transaction.
create function public.set_transaction_splits(p_transaction_id uuid, p_parts jsonb)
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
  if public.is_agent() then
    raise exception 'Splits can only be changed on the website.' using errcode = '42501';
  end if;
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

  delete from public.transaction_splits s where s.transaction_id = p_transaction_id;
  for part in select value from jsonb_array_elements(p_parts) loop
    insert into public.transaction_splits (transaction_id, category_id, amount, position)
    values (p_transaction_id, (part ->> 'category_id')::uuid, (part ->> 'amount')::numeric(14, 2), i);
    i := i + 1;
  end loop;
end
$$;

revoke all on function public.set_transaction_splits(uuid, jsonb) from public, anon;
grant execute on function public.set_transaction_splits(uuid, jsonb) to authenticated;
