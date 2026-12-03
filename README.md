# Budget Manager

A personal budgeting web app in the style of Copilot Money: bank accounts,
transactions, monthly budgets by category, income, savings goals and a
"Pending to review" queue. One owner uses it, signed in with a password and
an authenticator-app code.

- **Live site:** https://budget.torrezhq.com (sign-in required)
- **Public demo:** https://budget.torrezhq.com/demo (made-up data, no sign-in)

New here, human or AI agent? Read [`docs/HANDOVER.md`](docs/HANDOVER.md) for
how everything fits together and where things stand, and
[`AGENTS.md`](AGENTS.md) for the rules every change must follow.

## Stack

| Part | What |
| --- | --- |
| App | Next.js 16 (App Router, server actions), React 19, TypeScript, Tailwind CSS 4 |
| Hosting | Vercel; every push to `main` deploys the live site |
| Database and login | Supabase (Postgres with row-level security, email + TOTP two-factor, OAuth server for AI agents) |
| Banks | Plaid (daily sync at about 6 AM Eastern via Vercel Cron, plus "Sync now") |
| Apple Card / Cash / Savings | WalletFeed iPhone app, posting signed webhooks |
| Venmo | Venmo emails forwarded through Cloudflare Email Routing to a worker |
| Screenshot upload | Claude Haiku through the Anthropic API |
| Phone alerts | Web Push (`web-push`) and the Badging API, for the home-screen app |
| AI agents | MCP server at `/api/mcp` (`mcp-handler`) |

## Run it locally

Needs Node 20 or newer.

```bash
npm install
vercel env pull .env.local   # real settings, needs access to the Vercel project
npm run dev                  # http://localhost:3000
```

Without the Vercel project you can still run the public demo, which never
touches the database. Placeholder values are enough:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=dummy \
npx next dev -p 3100         # then open http://localhost:3100/demo
```

## Checks

Run all four before opening a pull request:

```bash
npm run lint
npx tsc --noEmit
npm test          # node's test runner over src/**/*.test.ts
npm run build
```

## Environment variables

Names only. Values live in Vercel's project settings, never in this repo.

| Name | Used for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (added by Vercel's Supabase integration) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase key; row-level security decides access |
| `SUPABASE_URL` | Server-side Supabase URL (integration) |
| `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` | Server-only admin client (`src/lib/supabase/admin.ts`) |
| `PLAID_CLIENT_ID`, `PLAID_SECRET` | Plaid keys (sandbox secret on Preview, production secret on Production) |
| `PLAID_ENV` | Optional: `sandbox` or `production` |
| `CRON_SECRET` | Protects `/api/cron/sync`; Vercel Cron sends it |
| `ANTHROPIC_API_KEY` | Reading transaction screenshots on the Upload page |
| `VENMO_INBOUND_ADDRESS` | The address Venmo emails are forwarded to |
| `VERCEL_ENV`, `VERCEL_PROJECT_PRODUCTION_URL` | Set by Vercel itself |

Vercel reads new values only on the next build, so redeploy after changing one.

## More docs

- [`docs/HANDOVER.md`](docs/HANDOVER.md): architecture, data model, every integration, deploys, feature history, open items
- [`AGENTS.md`](AGENTS.md): working rules for anyone changing the code
- [`supabase/README.md`](supabase/README.md): database, migrations, Plaid keys, login settings
- [`cloudflare/venmo-email-worker/README.md`](cloudflare/venmo-email-worker/README.md): how Venmo emails reach the app
