# Sprint 4 Plan (29.03 — 05.04.2026)

## Context

Surprise Arena v0.1 задеплоен на production. Накопилось 20 open issues (18 из прошлых спринтов + 2 новых бага). Build lock 05.04. Спринт фокусируется на P0-P1 багфиксах существующего функционала. Новые фичи (Yandex OAuth) отложены до Sprint 5.

## Scope: 7 задач

| # | ID | P | Задача | Оценка |
|---|-----|---|--------|--------|
| 1 | surprise-arena-3w6 | P1 | Rigged matchmaking срабатывает при рейде и Surprise-лиге | 0.5d |
| 2 | surprise-arena-4jz | P1 | Flee — подключать защищающегося перед resolving | 0.5d |
| 3 | surprise-arena-8h6 | P1 | Comeback x2 не применяется к массе в Лиге Сюрпризов | 0.5d |
| 4 | surprise-arena-2lq | P1 | Щит не снимается при рейде + нет предупреждения | 0.5d |
| 5 | surprise-arena-flt | P1 | Редкость награды не совпадает с обещанной + upgrade chance | 0.5d |
| 6 | surprise-arena-yw1 | P0 | Монетизация — валидация платежа через платформенный SDK | 1.5d |
| 7 | — | — | Интеграционное тестирование + деплой | 1.0d |

**Итого: ~5 дней работы + 1 день тестирования = 6 дней до build lock (1 день буфер).**

## Deferred

**Sprint 5 (новые фичи):**
- Yandex OAuth для standalone-веба (адаптация из slime-arena)

**Бэклог (P2-P4):**
surprise-arena-01h, 3ea, bav, n40, qav (P2) — косметика/документация.
surprise-arena-452, 4c1, 5o1, 70z, 85n, 9xk, b3w, wfq (P3), n90 (P4) — пострелиз.

---

## Зависимости

```
[3w6] rigged matchmaking ──┐
[8h6] comeback x2 ─────────┤── оба в DuelResolver.ts, делать 3w6 первым
                            │
[4jz] flee defender ────────┤── DuelRoom.ts, независим
[2lq] щит при рейде ────────┤── shield логика, независим
[flt] редкость награды ─────┘── figurine/reward логика, независим

[yw1] платежи ──────────────── ShopService + новые верификаторы, независим

[Yandex OAuth] ─────────────── auth.ts + новые файлы, полностью независим
```

---

## Детали реализации

### 1. surprise-arena-3w6 — Rigged matchmaking fix

**Проблема:** `getRiggedWinChance()` в `DuelResolver.ts` проверяет только `attackerWeight`, игнорируя режим и лигу. Rigged wins срабатывают в рейде и против Surprise-лиги.

**Фикс:** Добавить guard conditions — rigged matchmaking только при `mode === Hunt` и `league === Growth`.

**Файлы:**
- `server/src/meta/services/DuelResolver.ts` — добавить проверки mode/league
- Тесты — кейсы для рейда и Surprise-лиги

### 2. surprise-arena-4jz — Flee defender connect

**Проблема:** В `DuelRoom.ts` при flee против реального игрока код сразу ставит `defenderAction = Defend` и переходит в Resolving, не давая защитнику выбора.

**Фикс:** При flee против реального игрока переходить в `DefenderWaitConnect` вместо немедленного resolving. Существующая логика `resolveFlee()` уже поддерживает flee vs attack.

**Файлы:**
- `server/src/rooms/DuelRoom.ts` — изменить flow в `handleAttackerChoice()` для flee

### 3. surprise-arena-8h6 — Comeback x2 в Лиге Сюрпризов

**Проблема:** `comebackMultiplier` применяется только к gain, но не к массе в Surprise League.

**Фикс:** Проверить GDD 7.6 и трейс через `DuelSettlementService`. Применить множитель к weight-delta перед clamping.

**Файлы:**
- `server/src/meta/services/DuelResolver.ts` или `DuelSettlementService.ts`
- Тесты

### 4. surprise-arena-2lq — Щит при рейде

**Проблема:** При рейде щит лидера не снимается. Нет предупреждения о щите/укрытии перед атакой (как в охоте).

**Фикс:**
- Серверная сторона: снимать щит при рейде так же как при охоте
- Клиентская сторона: добавить предупреждение перед атакой рейдом о наличии щита/укрытия у цели

**Файлы:**
- Серверная логика щита (shield removal при рейде)
- Клиентский UI — предупреждение перед рейд-атакой

### 5. surprise-arena-flt — Редкость награды

**Проблема:** В Лиге Сюрпризов фактическая редкость коллекционной награды ниже обещанной (кроме мифической). Шанс повышения уровня награды (5% базовый, 10% Премиум, 15% ВИП — по ГДД) ни разу не сработал.

**Фикс:**

- Проверить логику определения редкости: промис на UI vs фактическая выдача на сервере
- Проверить код upgrade chance — базовый 5%, с Премиум 10%, с ВИП 15%
- Убедиться что статус Premium/VIP корректно учитывается при расчёте upgrade chance

**Файлы:**

- Логика выдачи наград (figurine/reward service)
- Клиентский UI обещания редкости

### 6. surprise-arena-yw1 — Валидация платежей (P0)

**Проблема:** `ShopService.buyShards()` принимает `platformTxId` без проверки через SDK. Любой клиент может отправить фейковый ID.

**Фикс:**
1. Новый `server/src/meta/platform/YandexPaymentVerifier.ts` — вызов Yandex Games Payments API
2. Новый `server/src/meta/platform/VKPaymentVerifier.ts` (или stub)
3. Интерфейс `PlatformPaymentVerifier` с `verifyPurchase(txId, expectedSku)`
4. Модификация `ShopService.buyShards()` — верификация перед выдачей

**Файлы:**
- `server/src/meta/services/ShopService.ts`
- Новые: `YandexPaymentVerifier.ts`, `VKPaymentVerifier.ts`

---

## Расписание

| День | Дата | Задачи |
|------|------|--------|
| 1 | 29.03 | 3w6 (rigged matchmaking) + 4jz (flee defender) |
| 2 | 30.03 | 8h6 (comeback x2) + 2lq (щит при рейде) |
| 3 | 31.03 | flt (редкость наград) + yw1 (платежи) start |
| 4 | 01.04 | yw1 finish + тесты |
| 5 | 02.04 | Буфер / доработки по результатам тестов |
| 6 | 03.04 | Интеграционное тестирование + деплой |
| — | 05.04 | **BUILD LOCK** |

---

## Верификация

1. **Баги (3w6, 4jz, 8h6, 2lq, flt):** `npm run test` — unit-тесты для каждого фикса
2. **Платежи (yw1):** тест с sandbox Yandex/VK Payments API
3. **Регрессия:** полный battle flow (hunt, raid, flee, comeback), shop purchase, auth
4. **Деплой:** `npm run build` → deploy на 72.56.235.153

---

## Риски

1. **yw1 (платежи):** API-ключи для Yandex/VK Payments могут потребовать отдельной регистрации → начинать на день 3
2. **4jz (flee):** изменение phase machine может сломать таймауты → использовать существующий DefenderWaitConnect
3. **8h6 (comeback):** неоднозначность "applied to mass" → уточнить по GDD перед реализацией
