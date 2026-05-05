# Contributing to Knobb

Thanks for contributing.

## Before You Start

- Use Node.js 18 or newer.
- Install dependencies with `npm install`.
- Copy `.env.example` to `.env.local` for local development.

## Local Workflow

Run the app:

```sh
npm run dev
```

Run the required checks before you open a pull request:

```sh
npm run lint
npm run test
npm run build
```

Helpful optional checks:

```sh
npm run preflight
npm run smoke:site
```

## Project Structure Guidelines

- Keep route-level composition in `src/pages/`.
- Put reusable UI in `src/components/`.
- Put shared stateful logic in `src/hooks/`.
- Put pure helpers, transforms, API adapters, and playback helpers in `src/lib/`.
- Keep files focused. If a file starts carrying multiple responsibilities, split it.

## Pull Request Expectations

- Keep changes scoped and reviewable.
- Avoid unrelated formatting churn.
- Do not commit generated output, local environment files, or machine-specific files.
- If you intentionally change visuals or behavior, call that out clearly in the PR description.
- Add or update tests when you change logic that can be covered automatically.

## Deployment Notes

- Netlify web deploy settings live in `netlify.toml`.
- Supabase migrations and edge functions live in `supabase/`.
- The repository CI workflow validates lint, tests, and build on GitHub.
