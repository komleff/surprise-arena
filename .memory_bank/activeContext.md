# Активный контекст

**Обновлён:** 2026-03-30

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Ветка: sprint5/manual-testing (PR #20 → master)
- Фаза: **Sprint 5 — VIP/Premium + rewarded video + багфиксы, ожидает merge**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Деплой

- VPS: 72.56.235.153 (Ubuntu 22.04, 2 ГБ RAM)
- Домены: surprise-arena.overmobile.space, surprise-arena.u2game.space
- SSH: root@72.56.235.153, ключ ~/.ssh/deploy_key (ai@fractal-xl)
- Стек: PM2 (1 процесс Express+Colyseus), nginx, PostgreSQL 14

## Sprint 5 (PR #20) — 16 коммитов, 3 раунда ревью

### Phase 0: Manual testing fixes
- [x] Guest JWT platformType: 'standalone' (5tp)
- [x] getSurprisePosition + Number() bigint fix (at1)
- [x] Shield: only when leader changes + inactivity + tiebreaker (ypv)
- [x] Leaderboard badges for own entry

### Phase 1: VIP/Premium gain multiplier
- [x] applyGainBonuses(): gain × (1 + comebackBonus + premiumBonus)
- [x] Premium ×1.5 Growth, VIP ×1.5 everywhere, stack ×2.5
- [x] All 8 gain branches + rigged
- [x] 6 new tests
- [x] UI hint on attack button + profile badges (01h, hy9)

### Phase 2: Rewarded video UI
- [x] MainScreen buttons (+1 ticket / +100g), daily counter
- [x] metaClient.claimReward() with platformAdSignature
- [x] production: 403 without signature

### Phase 3: UX fixes
- [x] Shelter confirm on all 4 attack paths (hunt/raid/revenge)
- [x] Server: hideService.stopHide() in hunt/raid/revenge
- [x] "Coming soon" alerts for Battle Pass / Skins

### Phase 4: Documentation
- [x] GDD v1.0.2: VIP/Premium, bots 67/33, rigged matchmaking

### Ревью
- 3 раунда: Claude Opus (APPROVED), GPT-5.4, GPT-5 Codex
- Accepted risk: rewarded ad crypto verification (deferred, daily limit as mitigation)

## Открытые issues (11)

- P2: 5u7 (login button), n40 (defender incoming), pzh (consume reconcile)
- P3: 1sm (collection mobile), 452, 4c1, 70z, 85n, 9xk, wfq
- P4: n90

## Sprint 6 (запланирован)

- Yandex OAuth для standalone-веба
- Rewarded ad crypto verification (surprise-arena-bi5)
