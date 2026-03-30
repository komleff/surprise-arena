# Sprint 6 — Fix Arena Sync Bugs

## Context

Михаил и Дмитрий выявили критические баги синхронизации при игре 2-3 реальных игроков (v0.2, 902 игрока в продакшене). Технический план составлен в `docs/plans/hazy-marinating-ocean.md`. Архитектор провёл анализ и выявил **4 критических замечания**, которые учтены ниже.

**Ветка:** `claude/fix-arena-sync-bugs-14pnI`
**Build lock:** 05.04.2026
**Источник:** диалог Михаил Иванов ↔ Дмитрий Комлев, 2026-03-29/30

---

## Замечания архитектора (MUST FIX)

| # | Замечание | Влияние |
|---|-----------|---------|
| A1 | **TTL 30с недостаточен** — макс. бой до 47с. Установить TTL=60с, safety-таймер 15с покроет "комната не создана" | BUG-1 |
| A2 | **TicketWalletService.deduct() не работает в транзакции** — использует `pool.query()`, нужна перегрузка `deductTx(client: PoolClient, ...)` | BUG-2 |
| A3 | **Не описана обработка "deduct failed" в settle()** — если билетов не хватит при settle, транзакция должна откатиться, клиент получить ошибку | BUG-2 |
| A4 | **Пропущен revenge/start** — третий endpoint с `deduct` (surprise.ts:506) должен быть мигрирован | BUG-2 |
| A5 | **REST /duel/result — авторизация участника** — добавить `WHERE attacker_id = $profileId OR defender_id = $profileId` | BUG-4 |

---

## Декомпозиция задач

### Приоритет 1 — CRITICAL (BUG-1 + BUG-2): Lock + Билеты

**Задача 1.1: Safety-таймер и TTL для lock**
- Файл: `server/src/meta/services/DuelCoordinator.ts`
- Добавить `setTimeout(15с)` в `createDuel()` — проверить `duelOptions:{duelId}` в кэше, если есть → снять lock
- Очистить таймер в `DuelRoom.onCreate()` (callback через общий регистр или удаление из кэша как сигнал)
- Изменить `ACTIVE_DUEL_TTL_MS`: 120с → **60с** (не 30с — замечание A1)

**Задача 1.2: Создать `deductTx` в TicketWalletService (замечание A2)**
- Файл: `server/src/meta/services/TicketWalletService.ts`
- Новая перегрузка `deductTx(client: PoolClient, profileId: string, cost: number): Promise<boolean>`
- Та же SQL-логика `UPDATE ... WHERE count >= cost`, но через переданный `PoolClient`

**Задача 1.3: Перенести списание в DuelSettlementService.settle()**
- Файлы:
  - `server/src/meta/routes/surprise.ts` — убрать `deduct` из `/hunt/start`, `/raid/start`, **`/revenge/start`** (замечание A4)
  - `server/src/meta/services/DuelSettlementService.ts` — вызвать `deductTx` ПЕРВЫМ шагом PG-транзакции
  - `server/src/meta/services/DuelCoordinator.ts` — принять и передать `ticketCost` через `DuelRoomOptions`
  - `server/src/rooms/DuelRoom.ts` — прокинуть `ticketCost` в `doResolve` → `settle()`
- Оставить pre-check баланса в REST (оптимистичная проверка)
- При `deductTx → false`: ROLLBACK, вернуть статус `insufficient_tickets` (замечание A3)
- В `DuelRoom.doResolve()` обработать этот статус → ошибка клиенту
- Убрать рефанд из catch-блока в surprise.ts

### Приоритет 2 — HIGH (BUG-6 + BUG-7 + BUG-8): Бонусы

**Задача 2.1: VIP-бонус ×2**
- Файл: `config/balance.json:77` → `vipGainBonus: 1.0`
- Тест: VIP → ×2, Premium → ×1.5
- Тест: VIP + Premium одновременно → применяется VIP (×2) — покрывает BUG-8

**Задача 2.2: Comeback конфиг-флаг**
- Файл: `config/balance.json:69-73` → добавить `comebackInSurpriseLeague: true`
- Файл: `server/src/meta/services/DuelResolver.ts:160-163` → проверка лиги
- Прокинуть через `DuelConfig` (серверный тип, shared не затрагивается)

### Приоритет 3 — MEDIUM (BUG-3 + BUG-4): Reconnect-safety

**Задача 3.1: Фильтрация результатов по duelId**
- Файл: `client/src/services/DuelClient.ts` — хранить `currentDuelId`, фильтровать в обработчике RESULT
- Файл: `client/src/ui/components/BattleResultScreen.tsx` — проверка `duelId === expectedDuelId`

**Задача 3.2: REST fallback для результата боя**
- Файл: `server/src/meta/routes/surprise.ts` — `GET /surprise/duel/result/:duelId`
  - Авторизация: `WHERE (attacker_id = $profileId OR defender_id = $profileId)` (замечание A5)
- Файл: `client/src/services/DuelClient.ts` — при disconnect запросить REST с retry + backoff
- Файл: `client/src/ui/components/BattleWaitScreen.tsx` — UI состояния reconnect

### Приоритет 4 — LOW (BUG-5): Таймауты ботов

**Задача 4.1: Сократить задержку для ботов**
- Файл: `server/src/rooms/DuelRoom.ts` — `fakeResponseDelay` 2-3с → 1-2с для ботов/офлайн

---

## Риски реализации

| Риск | Уровень | Митигация |
|------|---------|-----------|
| Double-spend при параллельных `/hunt/start` | CRITICAL | `deductTx` в PG-транзакции атомарен; при ROLLBACK клиент получит ошибку |
| settle() не вызовется (exploit: намеренный разрыв) | HIGH | Safety-таймер 15с снимет lock; бой без settle = бесплатный, но редко; мониторить метрику |
| TTL истечёт до конца боя | HIGH | 60с покрывает макс. 47с с запасом |
| REST /duel/result — утечка данных | MEDIUM | WHERE-проверка участника |
| x3 множитель (Comeback+VIP) не в GDD | MEDIUM | **Уточнить у оператора** |
| Серверный рестарт сбрасывает lock-кэш | LOW | Существующий риск, не усугубляется |

---

## Граф зависимостей

```
1.2 (deductTx) ──→ 1.3 (перенос deduct в settle)
1.1 (safety-таймер) ──→ может параллельно с 1.3

2.1 (VIP конфиг) ──→ покрывает BUG-8
2.2 (Comeback флаг) — независима

3.1 (фильтрация duelId) ──→ 3.2 (REST fallback использует duelId)

4.1 — полностью независима
```

**Параллелизация:** Приоритет 2 можно делать параллельно с Приоритетом 1 (разные файлы). Приоритет 3 после Приоритета 1 (зависит от стабильного DuelRoom).

---

## Scope спринта

### IN (Sprint 6):
- BUG-1 через BUG-8 (задачи 1.1–4.1)

### OUT (следующий спринт):
- UI статусов VIP/Premium/Comeback в профиле (beads: surprise-arena-yrg)
- 17 существующих issues из бэклога

---

## Верификация

1. `npm run build` — сборка без ошибок
2. `npm run test` — все тесты проходят
3. Новые тесты:
   - Unit: `deductTx` в транзакции (commit/rollback)
   - Unit: VIP приоритет над Premium (×2 vs ×1.5)
   - Unit: Comeback + VIP = ×3
   - Unit: safety-таймер снимает lock через 15с
4. Ручное тестирование:
   - Охота → убить WS → lock снялся за 15-60с, билеты НЕ списались
   - Охота → успешный бой → билеты списались ровно на huntCost
   - Два быстрых клика "Охота" → нет дублей
   - VIP-игрок → ×2 на экране атаки
   - Disconnect → REST fallback → реальный результат
5. Уровень ревью: **Critical** (затрагивает баланс, транзакции, shared state)

---

## Вопрос оператору

**Множитель x3 (Comeback ×2 + VIP ×2 = ×3)** — подтверждено ли GDD? Архитектор отмечает, что это существенный буст. Если не подтверждено — нужно ограничить или обсудить.
