# Sprint 5 Plan (29.03 вечер — 04.04.2026)

## Context

Sprint 4 merged (PR #19). Ручное тестирование выявило 6 багов — 3 уже исправлены (не закоммичены). VIP продаётся, но не даёт игровых бонусов (кроме figurine upgrade). До build lock 6 дней. Приоритет — монетизация работает end-to-end.

## Phase 0: Коммит фиксов из ручного тестирования (~30 мин)

6 незакоммиченных файлов на ветке `sprint5/manual-testing`:

| Файл | Фикс | Issue |
|------|------|-------|
| `server/src/meta/routes/auth.ts` | Guest JWT → `platformType: 'standalone'` | 5tp |
| `server/src/meta/services/DuelSettlementService.ts` | Щит: только при смене лидера + inactivity filter | ypv |
| `server/src/meta/services/LeaderboardService.ts` | `getSurprisePosition()` + `Number()` bigint fix | at1 (closed) |
| `server/src/meta/services/HomeAggregateService.ts` | `surprisePosition` для `myPosition` | at1 |
| `client/src/ui/components/BattleAttackerScreen.tsx` | `Number(position)` в `getRarityByPosition` | at1 |
| `client/src/ui/components/LeaderboardScreen.tsx` | Щит/укрытие badge для своей записи + стили | UX |

## Phase 1: VIP/Premium gain multiplier (P0, ~8h)

**Проблема:** Игрок покупает VIP — но кроме 15% шанса upgrade фигурки никакого эффекта нет.

**Решение:** По ГДД 7.6: `gain × (1 + comebackBonus + premiumBonus)`

| Статус | В Лиге роста | В Лиге сюрпризов |
|--------|-------------|-----------------|
| Без статуса | ×1 | ×1 |
| Premium (топ-3 ежечасная награда) | ×1.5 | ×1 |
| VIP (покупка) | ×1.5 | ×1.5 |
| Comeback | ×2 | ×2 |
| Premium + Comeback | ×2.5 | ×2 |
| VIP + Comeback | ×2.5 | ×2.5 |

**Реализация:**

1. **balance.json** — добавить `premium.premiumGainBonus: 0.5`, `premium.vipGainBonus: 0.5`
2. **shared/config.ts** — `PremiumConfig` интерфейс
3. **DuelInput** — добавить `attackerPremiumActive`, `attackerVipActive` (и для defender)
4. **DuelResolver.ts** — во всех 8 ветках gain заменить:
   ```
   // Было: gain = Math.round(gain * comebackMultiplier)
   // Стало: gain = Math.round(baseGain * (1 + comebackBonus + premiumBonus))
   ```
   Где `comebackBonus = comebackActive ? (multiplier - 1) : 0`, `premiumBonus` зависит от статуса и лиги
5. **DuelCoordinator.ts** — `DuelParticipant` + `premiumActive`, `vipActive`
6. **surprise.ts routes** — hunt/raid/revenge передают premium статус
7. **DuelResolver.test.ts** — тесты на premium gain в Growth, VIP everywhere, стак с comeback
8. **BattleAttackerScreen.tsx** — хинт множителя с учётом premium/VIP (issue 01h)
9. **ProfileScreen.tsx** — бейджи Premium/VIP/Comeback (issue hy9)
10. **HomeAggregateService** — `premiumGainBonus`/`vipGainBonus` в `balanceHints`

**Issues:** 5o1 (close), 01h (close), hy9 (close)

## Phase 2: Rewarded video UI (P2, ~6h)

**Проблема:** Backend `/rewarded/claim` готов. Провайдеры рекламы (Yandex/VK/Mock) готовы. Нет UI.

**Реализация:**

1. **MainScreen.tsx** — кнопка «Смотреть рекламу» с выбором награды (билет / восстановление массы)
2. **contracts.ts** — `rewardedAds: { claimsToday, maxPerDay }` в bootstrap
3. **HomeAggregateService** — добавить rewarded claims в bootstrap
4. **metaClient.ts** — `claimReward(rewardType, idempotencyKey)`
5. **RewardedAdFlow** — flow: кнопка → показ рекламы (IAdsProvider) → claim на сервере → refresh
6. **Production:** убрать блокировку `501` в route, оставить daily limit как защиту

**Issue:** qav (close)

## Phase 3: UX-фиксы из тестирования (~4h)

| # | Issue | Что | Оценка |
|---|-------|-----|--------|
| 1 | zg6 | Укрытие: кнопки активны + предупреждение (как щит) | 1h |
| 2 | 8dx | Comeback хинт: показывать реальный множитель | 0.5h |
| 3 | 5u7 | Кнопка «Войти» в профиле гостя | 1h |
| 4 | b3w | «Скоро!» popup для неактивных кнопок | 0.5h |
| 5 | 1sm | Collection screen mobile width (Galaxy S25) | 0.5h |

## Phase 4: Документация + build prep (~3h)

| # | Issue | Что |
|---|-------|-----|
| 1 | 3ea | GDD v1.0.2: VIP/Premium multipliers, rewarded video |
| 2 | bav | GDD: боты 67/33 defend/attack |

## Deferred (после релиза)

n40 (defender incoming), pzh (server-side consume — fallback на клиентский retry), 452, 4c1, 70z, 85n, 9xk, wfq, n90

## Расписание

| День | Дата | Задачи |
|------|------|--------|
| 0 | 29.03 вечер | Phase 0: коммит фиксов тестирования |
| 1 | 30.03 | Phase 1: VIP/Premium multiplier (config + DuelResolver + routes) |
| 2 | 31.03 | Phase 1 finish (tests + UI hints) + Phase 2 start (rewarded video) |
| 3 | 01.04 | Phase 2 finish + Phase 3 (UX-фиксы) |
| 4 | 02.04 | Phase 3 finish + Phase 4 (docs) |
| 5 | 03.04 | Тестирование + баг-фиксы + ревью |
| Lock | 04.04 | Build lock. Merge. |

## Риски

1. **VIP multiplier в 8 ветках** — много точек изменения в DuelResolver. Митигация: comprehensive тесты.
2. **Rewarded video production** — нет серверной верификации рекламы. Митигация: daily limit (5/день) как защита.
3. **pzh (consume reconcile) отложен** — если consume падает, покупка зависает. Митигация: клиентский retry при bootstrap.
