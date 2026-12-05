<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Keep the demo in step with the site

Every change to the signed-in site must also be made in the public demo at `/demo`, in the same pull request. The demo uses only the made-up data in `src/lib/demo/data.ts`, never real accounts or transactions, and never reads or writes the database. Pages share their views (for example `src/app/budget/budget-view.tsx`), so the demo usually just renders the same view with demo data from `src/app/demo/demo-state.tsx`.

## Working rules

These are the owner's standing rules. They apply to every change, by any
person or AI agent. Read `docs/HANDOVER.md` first for how the app fits
together and what's open.

1. **Never merge without the owner's yes.** Every push to `main` deploys the
   live site on Vercel. Work on a branch, open a pull request, and wait for
   the owner to say yes before merging. Merges are squash merges.
2. **Demo in the same pull request.** See above. Made-up data only. The one
   exception is the WalletFeed (Apple Wallet) feed, which is not in the demo.
3. **Check before building.** Before proposing something new, check whether an
   existing app, service or library already does it, and say so.
4. **No secrets in the repo.** Environment variables are named, never valued.
   The repo is public, so keep personal details (names, emails, balances,
   goals) out of code, docs, tests and commit messages too.
5. **Database changes go in a new migration.** Add a file to
   `supabase/migrations/` (timestamped name, runs in name order), and add it
   to both tables in `supabase/README.md`. The owner runs it in Supabase
   before the pull request that needs it is merged.
6. **Agent limits live in three places.** What a connected AI agent may do is
   listed in `src/app/agents/agent-limits.tsx`, implemented in
   `src/lib/agent/tools.ts`, and enforced by row-level security in the
   migrations. Change all three together.
   A new table agents may read needs the agent-aware two-factor rule
   (`... = 'aal2' or (select public.agent_approved())`, see
   `..._agent_approvals.sql`); the plain rule hides its rows from agents
   without an error. `src/lib/agent/two-factor-policies.test.ts` checks this.
7. **Run the checks.** `npm run lint`, `npx tsc --noEmit`, `npm test` and
   `npm run build` must pass. Check the demo page you touched at phone width
   (about 390px) and desktop width.
8. **Conventions.** Amounts below zero are money out. Dates are Eastern time
   (`src/lib/dates.ts`). Anything that touches bank data needs a two-factor
   (aal2) session (`requireTwoFactorUser` in `src/lib/auth.ts`).
9. **Keep the handover current.** When a feature ships, add it to the feature
   history in `docs/HANDOVER.md`, and update the open items there.
