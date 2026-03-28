# Активный контекст

**Обновлён:** 2026-03-29

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Ветка: master (PR #18 release/v0.1 ожидает мёрж)
- Фаза: **Release v0.1 — задеплоен на production**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Деплой

- VPS: 72.56.235.153 (Ubuntu 22.04, 2 ГБ RAM)
- Домены: surprise-arena.overmobile.space, surprise-arena.u2game.space
- SSH: root@72.56.235.153, ключ ~/.ssh/deploy_key (ai@fractal-xl)
- Стек: PM2 (1 процесс Express+Colyseus), nginx, PostgreSQL 14
- БД: 902 игрока (900 seed + 2 реальных)
- Бэкап: cron ежедневно 04:00

## Sprint 3.4 (PR #17) — audit fixes

- [x] F-03: revenge tickets
- [x] F-04: can_revenge
- [x] F-06: bootstrap → HomeAggregateService
- [x] F-08: shield participation
- [x] F-11: touchActivity
- [x] F-12: figurineCount
- [x] F-14: shield confirm + removal
- [x] F-16: HourlyPrize UTC alignment

## Release v0.1 (PR #18) — 6 коммитов, 3 раунда ревью

- [x] Deploy infrastructure (PM2, nginx, deploy.sh, provision.sh)
- [x] .env.example
- [x] WS URL через nginx /ws/ proxy (trailing slash fix)
- [x] CORS_ORIGIN env var
- [x] Unified dotenv paths (process.cwd())
- [x] dotenv в migrate.ts
- [x] disconnect() перед connect() — stale room lock fix
- [x] Comeback x2 hint на кнопке атаки
- [x] Colyseus inline в production (общий кэш, без Redis)
- [x] ENABLE_DEV_API=open для тестовых эндпоинтов (X-Dev-Key guard для релиза)
- [x] seed-leaderboard authMiddleware
- [x] package.json start path fix
- [x] migrations copy вне --skip-build
- [x] 900 seed-игроков

## Открытые issues (17)

- P0: монетизация — валидация платежа через SDK
- P1: flee — подключать защищающегося перед resolving
- P1: comeback x2 не применяется к массе серверно
- P1: defender incoming — реактивный flow
- P2: UI множитель, GDD update, боты документация, rewarded video
- P3-P4: premium/VIP, mass_restore, analytics, коллекция чужих, cosmetic
