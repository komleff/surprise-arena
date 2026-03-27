# Sprint 2 — Surprise Arena

## Контекст

**Sprint 1** реализовал полный MVP: 22 серверных модуля, 16 клиентских компонентов, 58 тестов. PR #3 смержен после 6 раундов ревью (35 исправлений).

**Проблема:** Код реализован, но не интегрирован end-to-end. 4 REST-эндпоинта возвращают 501 (stub), конфиг захардкожен, платформенная верификация отсутствует, анимации — placeholder. Нельзя запустить полный игровой цикл.

**Цель:** Довести MVP до играбельного состояния и подготовить к build lock.

**Дедлайны:**
- 03.04 — аниматор отдаёт ассеты
- 05.04 — build lock
- 12.04 — релиз

---

## Ветка спринта

```
main
  └── sprint-2/integration
```

---

## Phase 0: Wiring — подключение stub-эндпоинтов (День 1)

> 4 эндпоинта возвращают 501. Сервисы реализованы — нужно только связать.

### W-1: Wire hunt/start [~30мин]
- Маршрут: `POST /api/v1/surprise/hunt/start`
- Связать: `HuntMatchmaker.findTarget()` → `TicketWalletService.deduct(1)` → `DuelCoordinator.startHunt()`
- **Файл:** `server/src/meta/routes/surprise.ts:115-137`

### W-2: Wire raid/start [~30мин]
- Маршрут: `POST /api/v1/surprise/raid/start`
- Связать: `RaidService.validateRaid()` → `TicketWalletService.deduct(cost)` → `DuelCoordinator.startRaid()`
- **Файл:** `server/src/meta/routes/surprise.ts:189-207`

### W-3: Wire revenge/start [~15мин]
- Маршрут: `POST /api/v1/surprise/revenge/start`
- Связать: `BattleLogService.canRevenge()` → `DuelCoordinator.startRevenge()`
- **Файл:** `server/src/meta/routes/surprise.ts:209-270`

### W-4: Wire rewarded/claim + RewardedAdService [~1ч]
- Маршрут: `POST /api/v1/surprise/rewarded/claim`
- Создать: `RewardedAdService` (проверка лимита, начисление награды)
- Связать: `EggProfileService.checkAndIncrementRewardedClaims()` → начисление
- **Файлы:** `server/src/meta/services/RewardedAdService.ts` (новый), `server/src/meta/routes/surprise.ts:573-600`

---

## Phase 1: Config — RuntimeConfig loader (День 1–2)

> Beads: surprise-arena-hhm (P2) + surprise-arena-02n (P2)

### C-1: ConfigLoader [~2ч]
- Создать `server/src/config/ConfigLoader.ts`
- Маппинг balance.json (flat) → RuntimeConfig (nested)
- Singleton `runtimeConfig` доступен всем сервисам
- **Зависимости:** нет

### C-2: Подключить сервисы к конфигу [~30мин]
- TicketWalletService: `maxTickets`, `ticketRegenMinutes` из конфига
- RaidService: `raidCostTiers` из конфига
- DuelRoom: settlement config из конфига (вместо хардкода)
- **Зависимости:** C-1

---

## Phase 2: Security — платформенная верификация (Дни 2–3)

> Bead: surprise-arena-744 (P1)

### S-1: Yandex token verification [~1.5ч]
- Верификация подписи через Yandex Games Server API
- HMAC-SHA256 с `YANDEX_CLIENT_SECRET`
- **Файл:** `server/src/meta/platform/YandexVerifier.ts` (новый)

### S-2: VK launch params verification [~1.5ч]
- Верификация HMAC launch params
- `VK_CLIENT_SECRET` из env
- **Файл:** `server/src/meta/platform/VKVerifier.ts` (новый)

### S-3: Подключить верификаторы к auth route [~30мин]
- `server/src/meta/routes/auth.ts` → вызов verifier по platformType
- **Зависимости:** S-1, S-2

---

## Phase 3: CI/CD + тесты (Дни 3–4)

> Beads: surprise-arena-uwm (P2) + surprise-arena-wd9 (P1)

### T-1: GitHub Actions pipeline [~1ч]
- `.github/workflows/ci.yml`: install → build → test
- Trigger: push + PR to master
- **Файл:** `.github/workflows/ci.yml` (новый)

### T-2: Docker Compose для тестовой БД [~1ч]
- `docker-compose.test.yml` с PostgreSQL 15
- `npm run test:e2e` — запуск E2E с реальной БД
- **Файл:** `docker-compose.test.yml` (новый)

### T-3: E2E тесты settlement [~2ч]
- Полный hunt flow: matchmaker → DuelRoom → settlement → verify DB
- Settlement atomicity: concurrent settle() → verify no duplicates
- **Файл:** `server/src/__tests__/settlement.e2e.test.ts` (новый)

### T-4: E2E тесты shop [~1ч]
- buyShards idempotency (duplicate platformTxId)
- buyItem + insufficient balance
- **Файл:** `server/src/__tests__/shop.e2e.test.ts` (новый)

---

## Phase 4: Платформенные сборки (Дни 4–5)

> Bead: surprise-arena-0mb (P1)

### B-1: Yandex Games build [~1.5ч]
- Vite config для Yandex: inject SDK script, env vars
- Верификация: SDK init, auth, purchases (sandbox)
- **Файл:** `client/vite.config.yandex.ts` или env-based

### B-2: VK build [~1.5ч]
- Vite config для VK: inject VK Bridge, launch params
- Верификация: Bridge init, auth, payments
- **Файл:** `client/vite.config.vk.ts` или env-based

### B-3: Build scripts [~30мин]
- `npm run build:yandex`, `npm run build:vk`, `npm run build:standalone`
- **Файл:** `package.json` (scripts)

---

## Phase 5: Анимации (День 7 — после 03.04)

> Bead: surprise-arena-o7t (P1). Блокер: аниматор сдаёт 03.04.

### A-1: Интеграция 6 анимаций [~3ч]
- Получить ассеты от аниматора (Spine/spritesheet)
- Создать AnimationPlayer компонент
- Маппинг outcomeType → анимация
- Интеграция в BattleResultScreen
- Проверка размера: ≤ 5 MB суммарно
- **Файлы:** `client/src/ui/components/AnimationPlayer.tsx` (новый), assets

---

## Phase 6: Polish — мелкие фиксы (Дни 5–8)

> Bead: surprise-arena-i8t (P3)

### P-1: Перевод комментариев [~20мин]
- YandexAdapter.ts, YandexAdsProvider.ts, ScreenManager.tsx
- Английский → русский

### P-2: navigateTo конфликт имён [~15мин]
- ScreenManager.navigateTo() vs gameState.navigateTo() — разная семантика
- Переименовать один из них

### P-3: DuelResolver unused `gain` в DefendHold [~5мин]
- Удалить неиспользуемую переменную

---

## Таймлайн

| День | Дата | Задачи | Часов |
|------|------|--------|-------|
| 1 | 28.03 | Phase 0 (wiring 4 endpoints) + Phase 1 start (ConfigLoader) | ~4ч |
| 2 | 29.03 | Phase 1 finish + Phase 2 start (Yandex verification) | ~4ч |
| 3 | 30.03 | Phase 2 finish (VK verification) + Phase 3 start (CI/CD) | ~4ч |
| 4 | 31.03 | Phase 3 (E2E тесты) + Phase 4 start (builds) | ~5ч |
| 5 | 01.04 | Phase 4 finish (платформенные сборки) + Phase 6 (polish) | ~3ч |
| 6 | 02.04 | QA тестирование на платформах | — |
| 7 | 03.04 | **Аниматор сдаёт ассеты** → Phase 5 (анимации) | ~3ч |
| 8 | 04.04 | Финальное тестирование, фиксы | ~2ч |
| 9 | 05.04 | **BUILD LOCK** | — |

**Итого: ~25ч** (vs 190ч Sprint 1)

---

## Критический путь

```
W-1..W-4 (wiring) → C-1 (config) → S-1..S-3 (auth) → B-1..B-2 (builds) → QA
                                                                              ↑
A-1 (анимации, 03.04) ──────────────────────────────────────────────────────┘
```

---

## Минимальный срез (если не успеваем)

**Резать в первую очередь:**
1. A-1 (анимации → оставить placeholder)
2. T-3, T-4 (E2E тесты → отложить на пост-релиз)
3. P-1..P-3 (polish → не блокирует)

**Не резать:**
- Phase 0 (wiring — без них игра не работает)
- S-1, S-2 (верификация — без них production небезопасен)
- B-1, B-2 (сборки — без них нечего деплоить)

---

## Верификация

1. `npm run build` — все пакеты
2. `npm run test` — все тесты зелёные
3. Standalone: полный цикл hunt → battle → result → journal → revenge
4. `npm run build:yandex` + `npm run build:vk` — платформенные сборки
5. E2E: settlement atomicity с PostgreSQL
6. Auth: Yandex + VK верификация в sandbox
