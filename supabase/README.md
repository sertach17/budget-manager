# Database

The database is a Supabase Postgres project (budget-manager-db), connected to
the Vercel project through Vercel's Supabase integration, so its keys live only
in Vercel's environment settings. Nothing secret belongs in this repo.

## Migrations

Files in `migrations/` run in name order. To apply one, open the Supabase
dashboard, go to **SQL Editor**, paste the file and press **Run**.

Vercel's **Query** tab for the database runs only one statement at a time, so
there the file has to be wrapped in one block (turn off Read-only first, and
back on after):

```sql
do $mig$ begin execute $q$
-- paste the migration file here
$q$; end $mig$;
```

| File | Applied |
| --- | --- |
| `20261115000000_budget_tables.sql` | Nov 15, 2026, through Vercel's Query tab |
| `20261115010000_require_two_factor.sql` | Nov 15, 2026 via the Query tab |
| `20261115020000_plaid_items.sql` | Nov 15, 2026 |
| `20261115030000_venmo_email_feed.sql` | Nov 15, 2026 |
| `20261115040000_gmail_confirm_link.sql` | Nov 15, 2026 |
| `20261115050000_category_bank_matches.sql` | Nov 15, 2026 |
| `20261116000000_transaction_review.sql` | Yes (its feature is live; date not recorded) |
| `20261116010000_goals.sql` | Yes (its feature is live; date not recorded) |
| `20261116020000_agent_connection.sql` | Yes (its feature is live; date not recorded) |
| `20261116030000_agent_approvals.sql` | Yes (its feature is live; date not recorded) |
| `20261120000000_walletfeed.sql` | Yes (its feature is live; date not recorded) |
| `20261124000000_push_alerts.sql` | Nov 23, 2026, in the SQL Editor |
| `20261203000000_transaction_splits.sql` | Dec 3, 2026, through Vercel's Query tab |
| `20261204000000_transaction_dates.sql` | Dec 5, 2026, through Vercel's Query tab |
| `20261205000000_agent_splits_and_dates.sql` | Dec 5, 2026, through Vercel's Query tab |
| `20261206000000_profiles.sql` | Dec 6, 2026, through Vercel's Query tab |

`20261115010000_require_two_factor.sql` is already one block, so it can be
pasted into either editor as is.

| File | What it does |
| --- | --- |
| `20261115000000_budget_tables.sql` | Accounts, categories, imports, transactions and budgets, each locked with row-level security so a signed-in user only sees their own rows |
| `20261115010000_require_two_factor.sql` | Those tables also require a session that passed two-factor (aal2) |
| `20261115020000_plaid_items.sql` | Plaid connections and their access tokens, readable only by the server's service role; links accounts to their connection and keeps Plaid's category on each transaction |
| `20261115030000_venmo_email_feed.sql` | Venmo from forwarded emails: the feed settings, a log of each email's outcome, and a function that adds one Venmo transaction and moves the balance together (see `cloudflare/venmo-email-worker/README.md`) |
| `20261115040000_gmail_confirm_link.sql` | Keeps Gmail's forwarding confirm link (Google's own hosts only) for emails that carry a link instead of a code |
| `20261115050000_category_bank_matches.sql` | Lists which bank (Plaid) categories sort into each of your categories |
| `20261116000000_transaction_review.sql` | `reviewed_at` on transactions; empty means Pending to review |
| `20261116010000_goals.sql` | Goals, and `goal_id` on transactions |
| `20261116020000_agent_connection.sql` | AI agents over MCP: `agent_activity` log and the extra limits agents get on top of row-level security |
| `20261116030000_agent_approvals.sql` | An agent's sign-in counts as two-factor only within 15 minutes of you allowing it with two-factor |
| `20261120000000_walletfeed.sql` | Apple Wallet through WalletFeed: feed, accounts, transactions and event log, all server-only |
| `20261124000000_push_alerts.sql` | Phone alerts: the site's push key pair (made by the server, nothing to paste), each device that turned alerts on, and up to when you were last told about new transactions. All server-only |
| `20261203000000_transaction_splits.sql` | Split transactions: extra parts of a transaction, each in its own category, with the rest staying in the transaction's own category. A function replaces a transaction's parts in one step and checks them. Agents could read parts but not change them (changed by `20261205000000_agent_splits_and_dates.sql`). Run it before merging the pull request that adds splits |
| `20261204000000_transaction_dates.sql` | Changing a transaction's date: `chosen_posted_on` (your date) and `source_posted_on` (the date it came with), and a trigger that keeps your date in `posted_on` when a bank or WalletFeed update comes in. Agents couldn't change either (agents may set `chosen_posted_on` since `20261205000000_agent_splits_and_dates.sql`). Run it before merging the pull request that adds date changes |
| `20261205000000_agent_splits_and_dates.sql` | Connected agents: read split parts (the splits table gets the same two-factor rule as transactions; before this agents saw split transactions as one charge), split a transaction only through `set_transaction_splits`, and change a transaction's date (`chosen_posted_on`). Run it before merging the pull request that adds the agent tools for splits and dates |
| `20261206000000_profiles.sql` | Profiles: each person's name and photo (a small JPEG data URL) for their bubble on the settings menu and the sign-in page. Own row only, two-factor required, never read by agents. Run it before merging the pull request that adds the Profile page |

## Conventions

- Every table has `user_id`, filled in from the signed-in user.
- `amount` below zero is money out, above zero is money in.
- `fingerprint` on a transaction stops the same transaction from being counted
  twice. Plaid transactions use `plaid:<transaction id>`; Venmo uses
  `venmo:<transaction id>` and `venmo-transfer:<transfer id>`.

## Plaid keys (Vercel environment variables)

| Name | Where | Value |
| --- | --- | --- |
| `PLAID_CLIENT_ID` | Production and Preview | Client ID from Plaid's keys page (dashboard.plaid.com/developers/keys) |
| `PLAID_SECRET` | Preview | Sandbox secret (Plaid's fake bank) |
| `PLAID_SECRET` | Production | Production secret (real banks), saved as type Secret |
| `PLAID_ENV` | optional | `sandbox` or `production`; without it, the live site uses production and previews use sandbox |

All three were added in Vercel on Nov 15, 2026. Vercel only reads new values on
the next build, so redeploy after changing one.

Plaid's free Trial plan allows 10 bank connections in production. Removing a
connection doesn't give the slot back, so test with the sandbox first.

## Login settings (Supabase dashboard)

The app signs in with email and password, then asks for a 6-digit code from an
authenticator app. Accounts are invitation only. These are set in the Supabase
dashboard, not in code:

- **Authentication → Sign In / Providers:** "Allow new users to sign up" off.
- **Authentication → URL Configuration:** Site URL `https://budget.torrezhq.com`,
  plus redirect URL `https://budget.torrezhq.com/**`.
- **Emails:** the default Supabase emails are used for now (custom SMTP is
  needed to edit them). Their links come back to the Site URL with the session
  in the URL fragment; `src/app/login/email-link.tsx` picks that up. If custom
  SMTP is added later, point the Invite and Reset password links at
  `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite` (or
  `type=recovery`), which `src/app/auth/confirm/route.ts` handles.
- **Authentication → Multi-Factor:** TOTP (authenticator app) enabled.

To add a person: **Authentication → Users → Invite user**. The invite link
signs them in, then they choose a password and scan the two-factor QR code.
Each person gets their own separate budget: every table is per `user_id`, so
nobody sees anyone else's accounts, transactions, budgets or goals. Their
categories start empty (bank categories show until they make their own), and
all people share Plaid's 10-connection Trial limit.

To start a new person with the same categories (and bank matches) as someone
who already has them, run this once in the SQL Editor or Vercel's Query tab
after the new person has accepted their invite. Put the two sign-in emails in
place of the examples. Budgets amounts are not copied; each person sets their
own. Categories the new person already has (same name) are skipped.

```sql
insert into public.categories (user_id, name, group_name, kind, color, icon, is_excluded, plaid_categories)
select (select id from auth.users where email = 'new-person@example.com'),
       name, group_name, kind, color, icon, is_excluded, plaid_categories
from public.categories
where user_id = (select id from auth.users where email = 'copy-from@example.com')
on conflict (user_id, name) do nothing;
```
