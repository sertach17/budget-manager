# Handover guide

Everything a new person or AI agent needs to pick up this project and carry
on. Read this, then `AGENTS.md` (the rules), then the code. Last updated
Dec 6, 2026, with second people and profiles.

## What it is

A one-owner budgeting app in the style of Copilot Money. It pulls in money
from three kinds of sources (Plaid banks, Apple Wallet through WalletFeed,
Venmo emails) plus manual entries and uploads, sorts transactions into the
owner's categories, and shows budgets, income, goals and a review queue. It
runs as a website and as an iPhone home-screen app (PWA), and AI agents can
read and update it over MCP.

- Live: https://budget.torrezhq.com (invitation only, password + TOTP)
- Demo: https://budget.torrezhq.com/demo (public, made-up data)
- Hosting: Vercel project `budget-manager`; `main` is production
- Database: Supabase project `budget-manager-db`, linked through Vercel's Supabase integration
- Domain `torrezhq.com` and Venmo email routing: Cloudflare

## How the code is laid out

```
src/app/              pages (App Router) and server actions, one folder per page
  page.tsx            dashboard (dashboard-view.tsx, budget-card.tsx, review-list.tsx)
  transactions/       list with search, sort and filters; edit panel in ../transaction-row.tsx
  budget/ categories/ income/ goals/ accounts/ banks/ upload/ alerts/ agents/
  demo/               the public demo: same views, data from src/lib/demo/data.ts
  login/ mfa/ auth/ account/password/   sign-in, two-factor, invite and reset links
  oauth/consent/      approve an AI agent (needs a two-factor session)
  api/mcp/            MCP server for AI agents
  api/cron/sync/      morning Plaid sync (Vercel Cron, see vercel.json)
  api/wallet/[feedId] WalletFeed webhook
  api/venmo/inbound/  Venmo email webhook
src/lib/
  budget/             pure budget logic (summaries, goals, filters, balances) with tests
  plaid/              Plaid client and sync
  wallet/             WalletFeed verify, parse, apply
  venmo/              Venmo email DKIM check and parse
  statements/         CSV/OFX/QFX/QBO parsing (in the browser) and screenshot reading (Claude Haiku)
  push/               Web Push alerts
  agent/              MCP tools, agent session check, shared reads
  supabase/           clients: browser, server, admin (service role), proxy session refresh
  demo/data.ts        made-up demo data (seeded, always current month)
src/proxy.ts          Next.js 16 proxy (old "middleware"): session refresh and redirects
supabase/migrations/  SQL, run by hand in name order (see supabase/README.md)
cloudflare/venmo-email-worker/  Cloudflare Email Worker that forwards Venmo mail to the app
public/sw.js          service worker for phone alerts and the icon badge
```

Pages share their view components between the signed-in site and the demo
(for example `budget/budget-view.tsx`). The demo passes made-up data and a
client-side state provider (`demo/demo-state.tsx`) in place of server actions,
so most changes reach the demo for free, but demo-only state paths sometimes
need their own update.

## Sign-in and security

- Email and password, then a TOTP code. Every page with money data calls
  `requireTwoFactorUser()` (`src/lib/auth.ts`); without aal2 it redirects to
  `/mfa`. New sign-ups are off; people are invited in the Supabase dashboard.
- Every table has `user_id` and row-level security, and money tables also
  require an aal2 session (migration `..._require_two_factor.sql`).
- More than one person can have a sign-in. Each gets their own separate
  budget (nothing is shared between people) and connects their own banks,
  Apple Wallet and Venmo. Venmo needs one forwarding address per person:
  `startVenmo` gives the first the plain address and later people a `+`
  address (Cloudflare Subaddressing must be on). All people share Plaid's
  10-connection Trial limit.
- Profiles (`profiles` table, `/account/profile`): a name and a small photo
  for the person's bubble on the settings menu. After a two-factor sign-in the
  settings menu remembers the person on that device (`src/lib/saved-profiles.ts`,
  localStorage only), and the sign-in page shows a bubble for each person
  remembered there; tapping one fills in the email, × forgets it. The public
  sign-in page never lists anyone by itself.
- Server-only tables (Plaid tokens, WalletFeed, Venmo feed, push keys) have RLS
  on with no policies; only the service-role admin client reads them, after
  the page has checked the user's two-factor session.
- Open paths with no session check are listed in `src/lib/supabase/proxy.ts`
  (`/demo`, `/sw.js`, webhooks, `/api/mcp`, `/api/cron`, `/.well-known`). Each
  webhook checks its own signature or token.

## Data model

Tables, by migration:

| Table | Holds |
| --- | --- |
| `accounts` | Bank, card, Apple and own (manual) accounts with balances |
| `categories` | The owner's categories, groups, and which Plaid categories map to each (`plaid_categories`) |
| `transactions` | Every transaction: `amount` (below 0 = out), `posted_on` (the date everything reads), `chosen_posted_on` (a date the owner picked) and `source_posted_on` (the date it came with, kept while the owner's date stands), `source`, `fingerprint` (stops duplicates), `category_id`, `goal_id`, `reviewed_at` (null = Pending to review), `plaid_category`, `wallet_transaction_id` |
| `transaction_splits` | Extra parts of a split transaction, each in its own category (same sign as the transaction). What the parts don't cover stays in the transaction's own category. Changed only through `set_transaction_splits`, by the owner or an agent |
| `budgets` | Budget amount per category per month |
| `imports` | Statement and screenshot uploads |
| `plaid_items` | Plaid connections and access tokens (server-only) |
| `venmo_feeds`, `venmo_emails` | Venmo forwarding settings and a log of each email |
| `goals` | Savings goals; can follow an account (all or part of its balance) and count tagged transactions |
| `agent_activity`, `agent_approvals` | What connected AI agents changed; recent two-factor approvals of agents |
| `wallet_feeds`, `wallet_accounts`, `wallet_transactions`, `wallet_events` | WalletFeed (server-only) |
| `push_keys`, `push_subscriptions`, `push_state` | Phone alerts (server-only) |

Fingerprints: Plaid `plaid:<id>`, Venmo `venmo:<id>` and `venmo-transfer:<id>`,
uploads use statement fingerprints (`statementFingerprints` in
`src/lib/statements/parse.ts`).

## Where money comes from

### Plaid banks
`src/lib/plaid/`. Connect on the Banks page with Plaid Link. `syncBanks()`
(`sync-all.ts`) uses Plaid's transactions sync and is called by: the morning
cron (`/api/cron/sync`, 11:00 UTC daily, guarded by `CRON_SECRET`), the
"Sync now" button, and the `sync_banks` agent tool (at most every 30
minutes). New transactions arrive unreviewed and trigger a phone alert.
Plaid's free Trial plan allows 10 production connections and removed ones
don't come back, so test against the sandbox (Preview deploys use it).

### Apple Card, Apple Cash, Apple Savings (WalletFeed)
WalletFeed is a third-party iPhone app that reads Apple Wallet with Apple's
FinanceKit and posts changes to `/api/wallet/<feed id>`. Posts are signed the
Standard Webhooks way (`whsec_` secret, HMAC-SHA256, 5-minute window;
`src/lib/wallet/verify.ts`). The feed id and secret are set up on the Banks
page. Pending purchases keep their id and are updated in place. The endpoint
never answers 410 (that would switch the destination off in WalletFeed) and
answers 2xx only after saving (WalletFeed retries 5xx). Not in the demo, by
the owner's choice. Live since Nov 20, 2026 with history back to 2021.

A native iPhone app reading FinanceKit directly would need a paid Apple
developer account and a Mac; WalletFeed avoids that.

### Venmo
Venmo isn't on Plaid. Gmail forwards Venmo emails to an address on
torrezhq.com, Cloudflare Email Routing hands them to the worker in
`cloudflare/venmo-email-worker/`, which posts them to `/api/venmo/inbound`.
The app checks DKIM, parses the amount (`src/lib/venmo/parse.ts`) and adds the
transaction once. Details in that folder's README. If the balance drifts,
"Correct balance" on the Banks page fixes it.

### Manual and uploads
Own accounts are added on the Banks page; transactions can be added inside an
account page and move its balance. The Upload page reads CSV, OFX, QFX and QBO
statements in the browser, and screenshots of transaction lists with Claude
Haiku on the server (`ANTHROPIC_API_KEY`).

## Reviewing transactions

New transactions have `reviewed_at` null and show under Pending to review on
the dashboard. Tapping a transaction opens the edit panel
(`src/app/transaction-row.tsx`, a bottom sheet on phones): change category or
goal, "Save and mark reviewed" (primary), "Save", and for reviewed ones "Move
back to To review". The Transactions page has search (name or exact amount),
sort, and filters for review status, account, category and dates, all kept in
the page address (`src/lib/budget/filter-transactions.ts`).

Splits: "Split into categories" in the edit panel (`src/app/split-fields.tsx`)
adds parts, each with an amount and a category; the rest stays in the
transaction's own category. All budget math goes through `transactionParts()`
in `src/lib/budget/splits.ts`, so month totals, category pages ("Part of $X"),
the category filter and agent search count each part in its own category. A
split transaction is still reviewed and tagged with a goal as one transaction.
A pending bank charge that posts keeps its parts (`src/lib/plaid/sync.ts`).

Dates: the Date field in the edit panel (`src/app/date-field.tsx`) moves a
transaction to another day (not in the future), and so to that day's month in
budgets and totals. The server action `setTransactionDate` saves it in
`chosen_posted_on`; a trigger (`keep_chosen_date`, migration
`20261204000000_transaction_dates.sql`) keeps that date in `posted_on` and
remembers the source's own date in `source_posted_on`, so a Plaid or
WalletFeed update never puts the old date back. Plaid gives a pending charge a
new id when it posts, so `sync.ts` copies `chosen_posted_on` to the posted row
like the category and review mark; a WalletFeed purchase keeps its row.
Picking the original date again (or "Use original date") clears
`chosen_posted_on`, and the source's latest date comes back. Agents (tool
`set_transaction_date`) can change only `chosen_posted_on`, never `posted_on` or `source_posted_on`
(`agent_column_limits`). Changing the date of a transaction on an
own account doesn't move that account's balance, which already counts it.

## Phone alerts and icon badge

`/alerts` (Settings > Phone alerts). Uses Web Push with a VAPID key pair the
server makes on first use and keeps in `push_keys`. After a bank sync,
WalletFeed post or Venmo email adds new unreviewed transactions, the owner's
devices get a count-only alert (no amounts on the lock screen) and the app
icon badge shows the review count (`public/sw.js`). Manual adds and uploads
don't alert. On iPhone it needs iOS 16.4+ and the home-screen app. The demo
page shows only a local sample alert and never sets the real badge.

## AI agents (MCP)

`/api/mcp` is an MCP server (`mcp-handler`). An agent signs in through
Supabase's OAuth server with the owner's login, and the owner approves it on
`/oauth/consent` with a two-factor session; an agent token counts as
two-factor only if its sign-in started within 15 minutes of that approval
(`..._agent_approvals.sql`). The token acts as the owner, so RLS applies,
plus extra rules for agents.
Every table an agent reads needs that agent-aware two-factor rule; a table
with the plain aal2 rule silently returns nothing to agents (this hid split
parts from agents until `20261205000000_agent_splits_and_dates.sql`).
`src/lib/agent/two-factor-policies.test.ts` checks the migrations for it.

Tools (`src/lib/agent/tools.ts`): `list_accounts`, `list_categories`,
`search_transactions`, `get_budget_month`, `get_income`, `list_goals`,
`list_pending_review`, `set_transaction_category`, `set_transaction_goal`,
`set_transaction_date`, `split_transaction`, `mark_reviewed`,
`add_transaction`, `create_goal`, `update_goal`, `set_budget`, `sync_banks`.
Agents split only through `set_transaction_splits()` (the table lets an
agent's parts in only while that function runs) and change dates only through
`chosen_posted_on` (`agent_column_limits`). Agents can't delete anything or touch bank links,
Venmo, uploads, categories, settings or two-factor. Writes are logged to
`agent_activity` and shown on the Connected agents page (`/agents`). Agents
stay connected when the owner signs out of the website (PR #29).

## Look and feel

Always dark (no light mode), colorful accents, animations that respect
"reduce motion". Header has the settings menu; phones and the home-screen app
get a bottom tab bar. The header sits at `z-30` so menus draw over cards.

## Deploys and database changes

- Branch, pull request, checks, then squash-merge **only on the owner's yes**.
  Merging to `main` deploys production on Vercel. Preview deploys exist per
  PR but need a Vercel sign-in to open; test the demo locally instead, then
  on the live `/demo` after merge.
- Migrations are not run automatically. The owner pastes the file into the
  Supabase SQL Editor (or Vercel's Query tab wrapped in one block, see
  `supabase/README.md`) before the PR that needs it is merged.
- Settings that live outside the code: Vercel env vars, Vercel Cron, Supabase
  Auth settings (sign-ups off, Site URL, TOTP on, default emails), Plaid
  dashboard, Cloudflare Email Routing and the Venmo worker, WalletFeed's
  destination on the owner's iPhone.

## Feature history

| PR | Date (2026) | What |
| --- | --- | --- |
| #1 | Nov 15 | Budget tables with row-level security |
| #2, #3 | Nov 15 | Email login with two-factor |
| #4 | Nov 15 | Public demo with made-up data |
| #5, #6 | Nov 15 | Plaid bank connections; cleaner account names |
| #7, #8, #9 | Nov 15 | Venmo from emails; Gmail forwarding confirm link |
| #10, #11 | Nov 15 | Real accounts and spending on the home page; Categories page |
| #12 | Nov 15 | Copilot-style home page: settings menu, tabs, budget card |
| #13 | Nov 15 | Budget page, per-category transactions, tap-to-move |
| #14 | Nov 15 | Demo mirrors the signed-in site |
| #15 | Nov 15 | Reviewed marks and Pending to review |
| #16, #17 | Nov 15 | Tappable dashboard; easier transfer categories |
| #18, #19 | Nov 15 | Own accounts; statement upload |
| #20 | Nov 16 | Screenshot upload |
| #21 | Nov 16 | Mark any transaction as income |
| #22, #23 | Nov 16 | Account pages; own balances move with added transactions |
| #24 | Nov 16 | Goals |
| #25 | Nov 16 | iPhone home-screen app |
| #26, #27 | Nov 16 | AI agents over MCP, allowed with two-factor |
| #28 | Nov 16 | Morning bank sync; agents can start a sync |
| #29 | Nov 17 | Agents stay connected after sign-out |
| #30 | Nov 20 | Apple Wallet through WalletFeed |
| #31, #32 | Nov 23 | Redesign (dark, colorful, mobile edit sheet); menu and tab bar on top |
| #33, #34 | Nov 23 | Phone alerts; review count badge on the icon |
| #35 | Nov 24 | "Save and mark reviewed" in one tap |
| #36 | Nov 24 | Move a reviewed transaction back to To review |
| #37 | Nov 27 | Search, sort and filter on Transactions |
| #38 | Dec 2 | Handover docs (this file, CLAUDE.md, README) |
| #39 | Dec 3 | Split a transaction into categories |
| #40 | Dec 4 | Change a transaction's date, pending ones too |
| #41 | Dec 5 | Agents see split parts, split transactions and change dates |
| #42 | Dec 6 | A second person's sign-in: profiles with photo bubbles, sign-in page bubbles, one Venmo address each |

Each PR's description on GitHub has the details and the reasoning.

## Open items

- **Second person.** Separate budgets, chosen by the owner Dec 6, 2026.
  The person is invited in Supabase (see `supabase/README.md`); Cloudflare
  Subaddressing must be on before their Venmo emails can arrive.
- **Supabase emails** use Supabase's defaults; editing them needs custom SMTP.
  `src/app/auth/confirm/route.ts` is ready for the token-hash links if that
  changes.
- **Plaid** is on the free Trial plan (10 production connections in total).
- **Search, sort and filter** were tested on the demo; the owner checks them
  with real data.
