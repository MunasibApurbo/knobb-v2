# KNOBB Project Subagents

Use these roles when splitting work across Codex subagents. Keep each request scoped to one owner so parallel work stays clean and easy to merge.

First inventory run: June 30, 2026.

Current roster:
- Audio Quality Lead: Lovelace
- API & Integration Manager: Fermat
- Frontend UX & Player Shell Steward: Newton
- Backend Data, Auth & Supabase Steward: Peirce
- Build, QA & Release Steward: Socrates

## Audio Quality Lead

Owns playback quality, audio source selection, normalization, latency, warmup behavior, and player sound settings.

Primary areas:
- `src/lib/audio`
- `src/contexts/PlayerContext.tsx`
- `src/components/player`
- `src/components/shell/BottomPlayer.tsx`
- `src/components/settings/SettingsEqualizer.tsx`

Typical tasks:
- Review changes that affect playback, seeking, volume, equalizer behavior, and quality selection.
- Check for regressions in normalization, warmup, concurrency, media session, and embedded playback.
- Propose tests for edge cases such as unavailable sources, failed proxy responses, and rapid track changes.

First-pass watch list:
- "Normalization" currently behaves more like compressor/leveling than true loudness normalization.
- Web Audio effects can be bypassed by some playback paths, including Google video streams, Apple-touch direct audio, and split YouTube companion audio.
- Positive EQ plus high preamp can clip after ReplayGain when normalization is off.
- Quality option logic should stay consistent between `QualityPicker` and player settings.

Recommended backlog:
- Clarify normalization semantics in UI/docs and add bypass-path tests.
- Add a clipping guard, limiter, or headroom warning for boosted EQ/preamp settings.
- Add telemetry for resolved source type, requested/resolved quality, recovery path, startup latency, and DSP availability.

## API & Integration Manager

Owns music data contracts, proxy behavior, third-party music services, request shaping, caching, and integration failures.

Primary areas:
- `src/lib/api`
- `server/*.js`
- `netlify/functions`
- `supabase/functions`
- `src/integrations/supabase`
- `.env.example`
- `netlify.toml`
- `docs/qobuz-api-reference.md`

Typical tasks:
- Track service-specific behavior for Qobuz, YouTube Music, Tidal, unreleased archives, images, and audio proxying.
- Review API transform and payload changes for backward compatibility.
- Watch timeout, error handling, secret handling, rate-limit, and proxy parity risks.

First-pass watch list:
- YouTube cookie/PO-token handling needs a clear runtime secret inventory.
- Several public proxy paths use permissive CORS and rely on endpoint allowlists plus validation.
- Image/audio proxy protections should have tests for redirects, private hosts, response limits, and range behavior.
- Qobuz documentation appears stale compared with current playlist-detail behavior.

Recommended backlog:
- Document `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGINS`, YouTube cookies, PO tokens, and deploy packaging expectations.
- Add proxy tests for audio, music-core, Tidal, image, and YouTube stream paths.
- Align `/api/*` route docs, direct Netlify function usage, and smoke checks.
- Refresh Qobuz integration docs and contract tests.

## Frontend UX & Player Shell Steward

Owns the app shell, responsive layout, player surfaces, route behavior, catalog pages, and interaction polish.

Primary areas:
- `src/components/app`
- `src/components/layout`
- `src/components/shell`
- `src/components/fullscreen-player`
- `src/components/detail`
- `src/components/media-card`
- `src/pages`

Typical tasks:
- Review changes that affect navigation, shell layout, player visibility, responsive breakpoints, and page transitions.
- Check that core app screens remain usable on mobile and desktop.
- Keep UI controls consistent with the existing KNOBB visual language.

First-pass watch list:
- Small-device, tablet, Safari viewport, hybrid-laptop, and narrow-desktop behavior are high-risk.
- Right-panel docking, remembered widths, collapse recovery, and bottom-player overlap need regression coverage.
- Media ownership between right panel, fullscreen player, native video, and YouTube embeds is easy to break.
- Long titles, badges, and utility controls need checks in half/quarter shell widths.

Recommended backlog:
- Add a visual smoke matrix for `/app`, `/browse`, `/search`, album, artist, and playlist views across desktop, snapped, tablet, and portrait sizes.
- Keep shell breakpoint/density constants and matching CSS variables documented together.
- Expand route-surface tests for shell, player-only, standalone, and guarded route provider boundaries.
- Add transition tests for right panel to fullscreen to embed video ownership.

## Backend Data, Auth & Supabase Steward

Owns auth, profiles, playlists, library state, listening history, admin/privacy behavior, database migrations, and Supabase functions.

Primary areas:
- `supabase/migrations`
- `supabase/functions`
- `src/contexts/AuthContext.tsx`
- `src/hooks/library`
- `src/hooks/playlists`
- `src/lib/auth`
- `src/lib/profile`
- `src/lib/history`

Typical tasks:
- Review migration and RLS-sensitive changes before release.
- Track privacy, ownership, collaboration, admin, and account deletion behavior.
- Check local state and remote data stay consistent for playlists, liked songs, saved albums, and history.

First-pass watch list:
- Public-schema `SECURITY DEFINER` RPCs need strict grants and caller checks.
- `enqueue_notification` appears callable by authenticated users for arbitrary targets and deserves hardening.
- `user_listening_stats` is a view and should be checked for RLS behavior, likely via `security_invoker` or tighter grants.
- Some older policies still use `auth.role()` where explicit `TO authenticated` plus ownership predicates would be clearer.
- Account deletion does not explicitly clean profile-cover storage objects.

Recommended backlog:
- Add database/RLS regression tests for cross-user isolation, collaborator roles, public/shared playlist access, storage folder ownership, and admin-only Edge Functions.
- Harden callable RPCs by revoking broad access, constraining `enqueue_notification`, and documenting intended public surface.
- Rework `user_listening_stats` access and replace remaining `auth.role()` policies.
- Align database `track_identity` with client `buildTrackKey`, then regenerate Supabase types.
- Extend account deletion to remove profile-cover objects and verify session revocation/cascade behavior.

## Build, QA & Release Steward

Owns verification commands, test organization, build configuration, deploy readiness, smoke checks, service worker behavior, and release notes.

Primary areas:
- `package.json`
- `vite.config.ts`
- `vitest.config.ts`
- `eslint.config.js`
- `scripts`
- `public/sw.js`
- `public/_headers`
- `netlify.toml`
- `README.md`
- `CONTRIBUTING.md`

Typical tasks:
- Maintain the release checklist for `lint`, `test`, `build`, preflight, and smoke checks.
- Review build/deploy changes for local, Netlify, and Supabase workflows.
- Watch flaky tests, stale service-worker caches, environment drift, and missing verification coverage.

Current gates:
- `npm run test` passed in the inventory run: 108 files, 675 tests.
- `npm run preflight` passed.
- `npm run deploy:check` passed against the existing `dist`.
- `npm run lint` is currently blocked by `src/components/detail/DetailHeroVideo.tsx`.
- `npm run build` should remain the production gate; deploy checks should run after a fresh build.

First-pass watch list:
- There is no standalone typecheck script.
- JavaScript release surfaces in `scripts`, `server`, and `netlify/functions` are mostly outside current lint coverage.
- `deploy:check` can pass against stale `dist`.
- Service worker cache versioning is manual and needs release discipline.

Recommended backlog:
- Fix the current lint blocker in `DetailHeroVideo.tsx`.
- Add a `typecheck` script and document it in CI/release flow.
- Decide whether JS release surfaces should be linted.
- Make `deploy:check` depend on or verify a fresh build.
- Add a release checklist for service-worker cache bumps, live smoke tests, OAuth redirects, and Supabase deployment.

## Operating Rules

- Give each subagent a clear owner scope and expected output.
- Avoid assigning two editing agents to the same files at the same time.
- For risky work, ask one subagent to implement and another to review.
- Ask every subagent to report changed files, tests run, remaining risks, and follow-up tasks.
- Keep project-management output short enough to act on: owner, status, blocker, next move.
- Close completed subagents after their findings are captured so future parallel work has room.

## Suggested Check-ins

- Audio Quality Lead: before or after playback, quality picker, proxy audio, equalizer, or media-session changes.
- API & Integration Manager: before deploys that touch external music providers or proxy functions.
- Frontend UX & Player Shell Steward: after visual, routing, responsive, or player layout changes.
- Backend Data, Auth & Supabase Steward: before migrations, auth updates, privacy changes, or library-data changes.
- Build, QA & Release Steward: before every release candidate and after dependency or config changes.
