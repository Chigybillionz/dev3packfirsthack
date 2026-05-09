# Bounty Hunter AI

Autonomous bounty discovery for Web3 builders. The app uses React, Tailwind CSS, Supabase, Supabase Edge Functions, OpenAI, and a browser wallet flow to match bounties, draft proposals, and simulate a Base-ready application payload.

## Local Setup

```bash
npm.cmd install
npm.cmd run dev
```

Copy `.env.example` to `.env` and fill in:

```bash
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_BASE_CHAIN_ID=0x2105

SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
BOUNTY_SOURCES=gitcoin,bountycaster,superteam
GITCOIN_API_URL=https://grants-stack-indexer-v2.gitcoin.co/graphql
GITCOIN_API_KEY=
NEYNAR_API_KEY=
SUPERTEAM_API_KEY=
SUPERTEAM_API_URL=https://superteam.fun/api/agents/listings/live?take=20&deadline=2026-12-31&type=bounty
BOUNTY_API_URL=
BOUNTY_API_KEY=
SOURCE_NAME=web3-bounties
BOUNTY_API_URLS=
BOUNTY_API_KEYS=
SOURCE_NAMES=
MATCH_THRESHOLD=75
MAX_BOUNTIES=25
```

## Supabase Database

Run the migrations in `supabase/migrations`:

- `001_bounty_hunter_brain.sql`
- `002_realtime_matches.sql`
- `003_expand_search_profiles.sql`

These create `profiles`, `bounties`, `matches`, the joined match view, update triggers, and Realtime publication support for new match inserts.

## Edge Function Secrets

Set the secrets used by `hunter-cron` and `regenerate-pitch`:

```bash
supabase secrets set OPENAI_API_KEY=your-openai-key
supabase secrets set OPENAI_MODEL=gpt-4o-mini
supabase secrets set SUPABASE_URL=https://your-project.supabase.co
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
supabase secrets set BOUNTY_SOURCES=gitcoin,bountycaster,superteam
supabase secrets set GITCOIN_API_URL=https://grants-stack-indexer-v2.gitcoin.co/graphql
supabase secrets set NEYNAR_API_KEY=your-neynar-key
supabase secrets set SUPERTEAM_API_KEY=your-superteam-agent-key
supabase secrets set SUPERTEAM_API_URL=https://superteam.fun/api/agents/listings/live?take=20\&deadline=2026-12-31\&type=bounty
supabase secrets set MATCH_THRESHOLD=75
supabase secrets set MAX_BOUNTIES=50
```

`BOUNTY_SOURCES` enables the built-in universal fetcher adapters:

- `gitcoin`: reads Gitcoin Grants Stack data from the public indexer GraphQL endpoint.
- `bountycaster`: reads Farcaster bounty casts through Neynar search, so `NEYNAR_API_KEY` is required.
- `superteam`: reads Superteam Earn agent listings, so `SUPERTEAM_API_KEY` is required.

To scan custom JSON feeds instead, leave `BOUNTY_SOURCES` empty and use comma-separated Web3 feeds:

```bash
supabase secrets set BOUNTY_API_URLS=https://api-one.example/bounties,https://api-two.example/grants
supabase secrets set BOUNTY_API_KEYS=optional-key-one,optional-key-two
supabase secrets set SOURCE_NAMES=bountycaster,gitcoin,web3-grants
```

The `Expand Search` profile toggle is stored on `profiles.expand_search`. When enabled, the hunter searches across the broader Web3 space, treats adjacent domains as related matches, scores technical-writing opportunities around `70` as `Domain Match`, and labels transferable React-to-Solana frontend work as `Cross-Chain Opportunity`.

Deploy the functions:

```bash
supabase functions deploy hunter-cron
supabase functions deploy regenerate-pitch
```

Invoke the hunter manually for a demo check:

```bash
supabase functions invoke hunter-cron
```

For scheduled polling, create a Supabase scheduled function or call `hunter-cron` from an external cron provider.

## Demo Mode

The dashboard includes a small `Demo Mode` button in the right rail. It injects three high-signal demo bounties: a Base `Prime Fit`, a Gitcoin `Domain Match`, and a Superteam/Solana `Cross-Chain Match`.

## Verification

```bash
npm.cmd run build
npm.cmd run lint
node.exe --check scripts\hunter-scraper.mjs
```
