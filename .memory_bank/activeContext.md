# Активный контекст

**Обновлён:** 2026-03-29

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Ветка: sprint4/bugfixes (PR #19 → master)
- Фаза: **Sprint 4 — багфиксы + P0 платежи, ожидает merge**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Деплой

- VPS: 72.56.235.153 (Ubuntu 22.04, 2 ГБ RAM)
- Домены: surprise-arena.overmobile.space, surprise-arena.u2game.space
- SSH: root@72.56.235.153, ключ ~/.ssh/deploy_key (ai@fractal-xl)
- Стек: PM2 (1 процесс Express+Colyseus), nginx, PostgreSQL 14
- БД: 902 игрока (900 seed + 2 реальных)
- Бэкап: cron ежедневно 04:00

## Sprint 4 (PR #19) — 9 коммитов, 8 раундов ревью

### P0: Валидация платежей через SDK
- [x] YandexPaymentVerifier: формат подписи SDK (base64-hmac.base64-payload)
- [x] HMAC-SHA256 по raw bytes, timing-safe comparison
- [x] Fail-closed для unknown/missing platformType
- [x] Server-side SKU binding через подписанный payload (product.id)
- [x] Token binding: purchaseToken === payload.data.token
- [x] Cross-endpoint replay protection (sku_id в transactions)
- [x] IPaymentAdapter + YandexAdapter.purchase() + StandaloneAdapter dev stub
- [x] ShopScreen: реальный SDK flow (purchase → verify → consume)
- [x] Server-authoritative VIP duration (vipPackages каталог в balance.json)
- [x] VipPackageConfig vs VipPackage DTO — устранён naming conflict
- [x] Business errors → 400 (не 500)
- [x] /shop/catalog из runtimeConfig (не hardcoded)

### P1: Багфиксы
- [x] 3w6: rigged matchmaking — только Hunt + оба в Growth League
- [x] 4jz: flee — DefenderWaitConnect для реального защитника (шанс перехвата)
- [x] 8h6: comeback x2 — подтверждён тестами для Surprise League
- [x] 2lq: щит при revenge — предупреждение в JournalScreen
- [x] flt: tryUpgradeRarity подключён в settlement (5%/10%/15%)

### Ревью
- 8 раундов: 2 internal (Claude) + 4 external (Copilot, Claude Opus, GPT-5.4, GPT-5 Codex)
- 13 CRITICAL найдено и исправлено
- 3 APPROVED: Claude Opus (2 passes), GPT-5.4

## Открытые issues (15)

- P2: UI множитель, GDD update, боты документация, defender incoming, rewarded video, shop consume+reconcile
- P3: mass_restore, premium/VIP, MatchSearchScreen, API naming, analytics, «Скоро!», коллекция чужих
- P4: PlatformAdapter notify-методы

## Sprint 5 (запланирован)

- Yandex OAuth для standalone-веба (адаптация из slime-arena)
