-- Let connected AI agents read split parts.
--
-- 20261203000000_transaction_splits.sql gave transaction_splits the plain
-- "Require two-factor" rule (aal2 only). An agent's sign-in is always aal1;
-- it counts as two-factor only through agent_approved(), which
-- 20261116030000_agent_approvals.sql added to every other table's rule. So
-- row-level security quietly hid every part from agents: they saw a split
-- transaction as one charge in one category, and budget months without the
-- parts, while the website showed the split.
--
-- This gives transaction_splits the same rule as transactions. Agents still
-- can't add, change or remove parts (the "Agents never ..." rules and
-- set_transaction_splits() refuse them).
--
-- One statement, so it can be pasted into either editor as is.

alter policy "Require two-factor" on public.transaction_splits
  using ((select auth.jwt() ->> 'aal') = 'aal2' or (select public.agent_approved()))
  with check ((select auth.jwt() ->> 'aal') = 'aal2' or (select public.agent_approved()));
