# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository status

The monorepo skeleton described below is scaffolded and typechecks, but it is UI-thin: screens exist mainly to prove each architectural piece (routing, auth, RLS-backed queries, Realtime merge, deep link join, RHF+Zod form) is wired correctly end-to-end, not to be a finished product. No Supabase project is deployed yet (see Commands), RevenueCat/Sentry are installed but not configured, and most product screens (plans, flashcards, stats detail, teacher plan assignment) don't exist yet.

## Product

Verba — a mobile app for memorizing foreign words, built around teacher/student "rooms" (a teacher creates a room, students join via invite code/QR, teacher assigns word plans and sees live progress stats).

## Commands

All commands run from the repo root unless noted; the workspace uses pnpm (`packageManager` pinned in root `package.json`).

- `pnpm install` — install all workspace deps.
- `pnpm --filter mobile start` (or `pnpm mobile`) — start the Expo dev server. `... start --ios` / `--android` to target a simulator directly.
- `pnpm --filter mobile typecheck` / `pnpm --filter @verba/shared-types typecheck` — `tsc --noEmit` for each package; there is no top-level `pnpm typecheck` yet, run per-package.
- No lint or test tooling is configured yet in either package — don't invent `pnpm lint`/`pnpm test` commands.
- `apps/mobile/.env` (copy from `.env.example`) needs `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` before the app will run — `src/lib/supabase.ts` throws at import time if they're missing.
- Backend requires the Supabase CLI (not installed in this environment — `brew install supabase/tap/supabase` or similar) and Docker for local dev: `supabase start`, then migrations in `supabase/migrations/` apply automatically. `supabase functions serve <name>` to run an Edge Function locally; secrets for the Edge Functions come from `supabase/functions/.env` (copy from `.env.example`) via `supabase secrets set --env-file`.
- `pnpm gen-types` (root) regenerates `packages/shared-types/src/database.ts` from a running local Supabase instance — see "Shared types" below before touching that file by hand.

## Monorepo layout

```
apps/mobile/              # Expo Router app (see below)
supabase/migrations/      # SQL migrations — 20260820120000_init_schema.sql is the whole current schema
supabase/functions/
  _shared/                # cors.ts, requireSubscriber.ts (subscription-tier gate used by both gated functions)
  generate-content/       # batch LLM content generation — internal only, gated by a shared secret header, not user auth
  grade-answer/           # grades open-ended answers — subscription-gated, Haiku
  get-hint/               # personalized hints — subscription-gated, Haiku
packages/shared-types/    # @verba/shared-types — DB row types + cross-runtime request/response contracts
```

**Stack**: Expo (React Native, managed workflow) + TypeScript + Expo Router, Zustand (client state), TanStack Query (server state/cache), React Hook Form + Zod, NativeWind, reanimated/gesture-handler. Backend is Supabase (Postgres + Auth + Realtime + Storage + Edge Functions/Deno) with pgvector enabled for future semantic comparison. All teacher/student authorization is enforced via Postgres Row Level Security, not app-layer checks. Payments go through RevenueCat over App/Play Store IAP (no custom billing), with a webhook updating `profiles.subscription_tier` — not yet implemented. Sentry for crash/error reporting — installed and config-plugin registered, not yet initialized with a DSN.

**Data model** (implemented in `supabase/migrations/20260820120000_init_schema.sql`, mirrors DESIGN.md §3): `profiles` (role: teacher|student), `rooms` → `room_members`, `plans` → `plan_words`; content tables `words`, `word_content`, `confusable_groups`, `example_sentences`, `synonym_sets`; per-user tables `user_words`, `progress` (spaced-repetition state per student/word). Every table has RLS enabled; content tables are readable by any authenticated user and writable only by the service role (i.e. only from Edge Functions).

**Room joining**: invite code + QR encoding a `verba://join/{invite_code}` deep link, handled by `app/join/[code].tsx` (no universal-link fallback configured yet — `scheme: "verba"` only). Joining goes through the `join_room` Postgres RPC (`SECURITY DEFINER`, same migration file) rather than a direct client-side INSERT into `room_members` — there is intentionally no client INSERT policy on that table. `join_room`'s `room_full` status is reserved in `packages/shared-types` but the function never returns it yet, since DESIGN.md §10 hasn't settled room size limits.

## apps/mobile architecture

Expo Router file-based routing under `app/`: `_layout.tsx` is the root — wraps everything in `GestureHandlerRootView` → `SafeAreaProvider` → `QueryClientProvider`, and owns the one `supabase.auth.onAuthStateChange` listener that resolves the signed-in user's `profiles.role` and writes it into `useSessionStore` (`src/store/useSessionStore.ts`, Zustand — the only global client state right now; per DESIGN.md, server data lives in TanStack Query, not here). `app/index.tsx` reads that store and redirects into `(teacher)` or `(student)` route groups, or to `/sign-in`. Each role group has its own `_layout.tsx`; there is no route-level guard beyond that redirect yet (a signed-out user hitting a `(teacher)`/`(student)` URL directly is not blocked).

Data-fetching hooks live in `src/hooks/` and follow one pattern: a TanStack Query wrapping a typed `supabase.from(...)` call. `useRoomProgress.ts` is the one that matters most architecturally — it implements DESIGN.md §5's Realtime-merge-not-refetch rule: it subscribes to `postgres_changes` on `progress` filtered with `student_id=in.(...)`, and merges each event straight into the query cache via `queryClient.setQueryData`, relying on the RLS policy that lets a teacher read their students' progress. `app/(teacher)/rooms/[roomId].tsx` layers a `useDebouncedValue` (`src/hooks/useDebouncedValue.ts`) on top of the aggregate computed from that cache, per §5's "debounce expensive aggregate recomputation."

**Content generation strategy** — the key architectural split is *cached in DB (one-time cost) vs. generated live (per-request cost)*, not "API vs LLM":
- Bootstrap content (mnemonics, confusable groups, tags, example sentences) is generated once by batch LLM calls and stored in `word_content`/`confusable_groups`/`synonym_sets`; available to all users including free tier, since cost doesn't scale with user count.
- Live LLM calls (answer grading, on-demand hints, region-specific fresh examples) are gated behind `profiles.subscription_tier` checks inside the `grade-answer`/`get-hint` Edge Functions, since these cost money per request.
- Model choice: Haiku for grading/hints (cheap, low latency), Sonnet for bootstrap generation (one-time, quality matters).

Free content APIs used for bootstrap data: Free Dictionary API (definitions/transcription), Datamuse (synonyms), Tatoeba (example sentences).

`grade-answer` and `get-hint` share their subscription-tier gate via `supabase/functions/_shared/requireSubscriber.ts` (checks `profiles.subscription_tier === 'premium'` before ever calling the LLM); `generate-content` is gated by an `x-internal-secret` header instead, since it has no end-user session. The Edge Functions do **not** import `@verba/shared-types` — Deno's module resolution can't reach a pnpm workspace package, so each function redeclares its request shape inline. If you change a request/response contract, update it in both the function file and `packages/shared-types/src/index.ts`.

## Shared types

`packages/shared-types` (`@verba/shared-types`) is meant to hold `supabase gen types typescript` output, but `src/database.ts` is currently **hand-authored** to mirror the migration file (the CLI/Docker needed for real codegen isn't available in every environment). It intentionally includes a `Relationships: []` field per table — `@supabase/postgrest-js`'s generic constraints silently resolve query results to `never` without it. When you change the schema, update this file by hand to match (or run `pnpm gen-types` if you have `supabase start` available) — don't let it drift, since `apps/mobile/src/lib/supabase.ts` is typed against it. `src/index.ts` also carries hand-written cross-cutting contracts that aren't DB tables: `JoinRoomResult` (the `join_room` RPC's return shape) and the Edge Function request/response types.

## Open decisions (see DESIGN.md §10)

- Spaced-repetition algorithm not yet chosen (SM-2 vs FSRS).
- Per-user/day rate limits for live LLM calls not yet defined.
- Source for region-specific "news examples" content not yet finalized.

## Agent skills

### Issue tracker

Issues live in GitHub Issues (rznv-prime/Verba), via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
