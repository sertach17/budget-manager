-- Profiles: each person's name and photo, shown in their bubble on the
-- settings menu and, on devices where they've signed in, on the sign-in page.
--
-- One row per person, added the first time they save their Profile page.
-- The photo is a small square JPEG (160 by 160) kept as a data URL, so there
-- is no storage bucket to set up.
--
-- Agents never read profiles: the plain two-factor rule below hides them
-- (agent tokens are aal1), and src/lib/agent/two-factor-policies.test.ts
-- lists this table as one agents never read.
--
-- Run this before merging the pull request that adds the Profile page.

create table public.profiles (
  user_id      uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 40),
  photo        text check (char_length(photo) <= 60000 and photo like 'data:image/jpeg;base64,%'),
  updated_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;

create policy "Own profile" on public.profiles
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Require two-factor" on public.profiles as restrictive
  for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2')
  with check ((select auth.jwt() ->> 'aal') = 'aal2');
