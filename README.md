# Knobb

Knobb is a desktop-first React/Vite music app with a custom playback UI, Netlify server helpers, and Supabase-backed account and library features.

## Current Status

- The canonical app source lives in `src/`.
- The website intentionally blocks unsupported small-screen touch devices in `src/App.tsx`; the current web release is desktop-only.
- The repo is organized around smaller domain folders so route files, hooks, and utilities stay focused and easier to maintain.

## Repository Layout

- `src/pages/`: route-level screens grouped by product area (`auth`, `discovery`, `catalog`, `app`, `legal`)
- `src/components/`: reusable UI, shells, media cards, dialogs, and page sections
- `src/hooks/`: focused hooks grouped by domain (`library`, `media`, `player`, `ui`, `data`, `auth`, `navigation`)
- `src/lib/`: API clients, transforms, playback helpers, navigation helpers, and shared utilities
- `src/contexts/`: app-wide state providers
- `netlify/functions/`: serverless endpoints used by the website deploy
- `server/`: shared proxy helpers used by tests and deploy targets
- `supabase/`: project config, SQL migrations, and edge functions
- `scripts/`: project automation for preflight, smoke checks, build prep, and Supabase deploys
- `public/`: static assets copied into the web build
- `docs/`: implementation notes and external API references, including the [Qobuz API reference](docs/qobuz-api-reference.md)

## Stack

- React 18
- TypeScript
- Vite
- Tailwind CSS
- Radix UI
- Framer Motion
- Supabase
- Netlify Functions

## Local Development

Requirements:

- Node.js 18+
- npm

Setup:

```sh
npm install
cp .env.example .env.local
npm run dev
```

## Verification Commands

Run these before opening or merging a pull request:

```sh
npm run lint
npm run test
npm run build
```

Additional helpers:

```sh
npm run preflight
npm run smoke:site
npm run preview
```

## Environment Variables

Frontend runtime:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_TURNSTILE_SITE_KEY`
- `VITE_SITE_URL` (recommended for canonical URLs and share metadata)

Server and function runtime:

- `YTMUSIC_COOKIE`
- or `YTMUSIC_COOKIE_FILE`
- `YTMUSIC_VISITOR_DATA` (optional)
- `YTMUSIC_PO_TOKEN` (optional)
- `SUPABASE_ACCESS_TOKEN` (for `npm run supabase:deploy`)
- `SUPABASE_DB_PASSWORD` (for `npm run supabase:deploy`)
- `SUPABASE_PROJECT_REF` (optional override for deploys)

Use `.env.example` as the starting point for local setup. Do not commit local environment files.

## Deployment Notes

### Netlify

This repo is configured for Netlify in `netlify.toml`.

- Build command: `npm run build`
- Publish directory: `dist`
- Functions directory: `netlify/functions`

Recommended Netlify environment variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_TURNSTILE_SITE_KEY`
- `VITE_SITE_URL`
- `YTMUSIC_COOKIE` or `YTMUSIC_COOKIE_FILE`
- optional `YTMUSIC_VISITOR_DATA`
- optional `YTMUSIC_PO_TOKEN`

### Supabase

Supabase migrations and edge functions live in `supabase/`.

To deploy them manually:

```sh
npm run supabase:deploy
```

That script expects `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` in the environment.

### GitHub

The repo includes a minimal CI workflow at `.github/workflows/ci.yml` that runs lint, tests, and a production build on pushes and pull requests.

This repo is publish-ready as source: generated build output, local scratch files, Netlify cookies, and environment files are intentionally ignored. Keep redirects in `netlify.toml` as the single source of truth for Netlify deploys.

## Maintainer Notes

- Keep route files thin and move reusable UI into `src/components/`.
- Keep domain logic in `src/hooks/` or `src/lib/`, not inline in page components.
- Prefer small, focused files and PRs over broad rewrites.
- Call out intentional visual or behavior changes explicitly in pull requests.
