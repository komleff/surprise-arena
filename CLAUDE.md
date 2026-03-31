# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Surprise Arena — multiplayer battle game (Kinder Surprise egg theme). Players grow in weight, fight duels, collect figurines. Targets Yandex Games + VKontakte platforms. Release: April 12, 2026.

## Commands

```bash
npm run dev              # server + client in parallel (concurrently)
npm run dev:server       # server only (tsx watch, port 3000)
npm run dev:client       # client only (vite, port 5173)
npm run build            # full build: shared → server → client
npm run build:yandex     # client build for Yandex Games
npm run build:vk         # client build for VKontakte
npm run test             # all workspaces (vitest)
npm run test --workspace=server    # server tests only
npm run test --workspace=shared    # shared tests only
npm run db:migrate --workspace=server  # run database migrations
```

To run a single test file:
```bash
npx vitest run path/to/file.test.ts --workspace=server
```

## Architecture

**Monorepo** (npm workspaces, no Turborepo): `client/`, `server/`, `shared/`.

### Shared (`shared/src/surprise/`)
Zero-dependency isomorphic package. Single source of truth for:
- **formula.ts** — pure battle math (sigmoid win chance, mass exchange, flee probability)
- **contracts.ts** — API DTOs (bootstrap, profile, leaderboard, journal, collection, shop)
- **enums.ts** — League, Action, DuelOutcome, LogEntry types
- **config.ts** — RuntimeConfig types matching `config/balance.json`
- **prizes.ts** — hourly prize tables, figurine rarity

Client imports shared for UI hints; server imports shared for authoritative calculations.

### Server (`server/`)
Express + PostgreSQL (raw SQL via `pg`, no ORM) + Colyseus (WebSocket battles).

- **Entry**: `src/meta/server.ts` — Express app, CORS, routes
- **Services**: `src/meta/services/` — 19 services (EggProfile, DuelCoordinator, DuelResolver, TicketWallet, ShardWallet, HuntMatchmaker, etc.)
- **Colyseus room**: `src/rooms/DuelRoom.ts` — transport-only, no tick simulation. Battle is a one-off event resolved in <100ms
- **Routes**: `src/meta/routes/surprise.ts` (game logic), `auth.ts` (JWT auth)
- **DB**: `src/db/pool.ts` (connection pool), `src/db/migrations/` (idempotent SQL)

Key patterns:
- **Server-authoritative**: all state validated server-side in transactions
- **Lazy evaluation**: `hide_until`, `last_regen_at` evaluated on-demand (no cron), except HourlyPrizeService (setInterval)
- **Idempotent value ops**: mass/tickets/shards use `operationId`
- **Reconnect-safe**: battle result available via REST (`GET /duel/result/:duelId`) as WebSocket fallback

### Client (`client/`)
Preact + TypeScript + Vite. `@preact/signals` for state.

- **Entry**: `src/main.tsx` — boot flow, screen/modal registration
- **Navigation**: `ui/screens/ScreenManager.tsx` — stack-based push/pop
- **State**: `ui/signals/gameState.ts` — reactive signals (profileData, authToken, etc.)
- **API client**: `api/metaClient.ts` — HTTP calls to server
- **Battle client**: `services/DuelClient.ts` — Colyseus WebSocket
- **Platform abstraction**: `platform/PlatformManager.ts` → adapters (Yandex, VK, Standalone) implementing `IAuthAdapter` + `IAdsProvider`

### Battle Flow
1. Client POST `/api/v1/surprise/hunt` or `/raid`
2. Server creates Colyseus DuelRoom, returns room code
3. Client joins via WebSocket → attacker choice (15s) → defender choice (20s) → server resolves
4. Auto-defend on timeout. Result broadcast + persisted for REST fallback

### Two-Tier Leagues
Growth (0–500g, safe, bots) → Surprise (500g+, risky, real players). Thresholds in `config/balance.json`.

## Rules

Detailed rules are in `.claude/rules/` (auto-loaded by glob pattern):
- `universal.md` — language (Russian comments, English identifiers), git workflow (no main push), quality gates
- `server.md` — transactions, idempotency, no tick simulation, lazy evaluation
- `client.md` — Preact/signals patterns, ScreenManager navigation, platform adapter usage
- `shared.md` — zero deps, pure functions, no side-effects
- `tests.md` — TDD (RED→GREEN→REFACTOR), AAA pattern, mock external APIs but not DB or shared formulas

## Priority of Truth Sources

1. Architecture doc (`docs/architecture/`)
2. Technical specification
3. GDD / business requirements (`docs/gdd/`)
4. `.memory_bank/` — current project context
5. Other documents

On conflict between sources — escalate to operator.

## Key Config

`config/balance.json` — 150+ parameters controlling leagues, combat formulas, economy, timeouts, prizes, shop prices. All balance-dependent features read from this file.
