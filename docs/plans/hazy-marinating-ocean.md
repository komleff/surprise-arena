# Fix Arena Sync Bugs — Surprise Arena v0.2

## Context

Михаил обнаружил критические баги синхронизации при игре 2-3 реальных игроков.
Дмитрий подтвердил: "временное решение трещит по швам" — оффлайн-бои ломаются при нескольких онлайн-игроках.
Дополнительно выявлены баги бонусной системы (VIP/Premium/Comeback).

Источник: диалог Михаил Иванов ↔ Дмитрий Комлев, 2026-03-29/30.

---

## Часть A — Баги синхронизации боёв

### BUG-1: Lock не снимается после ошибки боя (CRITICAL)

**Симптом:** После "Соединение с боем прервано" последующие охоты блокируются "Один из участников уже в активном бою".

**Первопричина:** Разрыв между установкой lock и созданием Colyseus-комнаты.

Поток:
1. REST `/hunt/start` → `DuelCoordinator.createDuel()` устанавливает lock в in-memory cache (строка 174)
2. HTTP-ответ с `duelId` + `joinToken` → клиент
3. Клиент подключается к WS `client.create('duel', ...)` → создаёт DuelRoom

**Проблема:** Если шаг 3 не происходит (сетевой сбой, WS недоступен), lock установлен (TTL 120с), но DuelRoom не создана → `onDispose` никогда не вызовется → lock висит до TTL.

**Файлы:**
- `server/src/meta/services/DuelCoordinator.ts:122-189` — createDuel() устанавливает lock
- `server/src/rooms/DuelRoom.ts:210-217` — onDispose() снимает lock
- `server/src/meta/routes/surprise.ts:100-257` — /hunt/start endpoint

**Решение:**
1. Добавить safety-таймер в `DuelCoordinator.createDuel()`: через 15с проверить кэш `duelOptions:{duelId}` — если опции всё ещё в кэше (комната не создана), очистить lock
2. Уменьшить `ACTIVE_DUEL_TTL_MS` со 120с до 30с (бои длятся ~15с макс.)

---

### BUG-2: Билеты списываются за неудачные бои (CRITICAL)

**Симптом:** Было 20 билетов → охота прервана → после нескольких попыток → успешная охота → осталось 17 (потеряно 3 лишних). После сброса lock и охоты — минус 11 билетов.

**Первопричина:** Билеты списываются ДО создания WS-комнаты (surprise.ts:138). Если WS-подключение не произойдёт → рефанда НЕТ.

**Файлы:**
- `server/src/meta/routes/surprise.ts:138-147` — момент списания
- `server/src/meta/services/TicketWalletService.ts:75-94` — deduct/refund
- `server/src/rooms/DuelRoom.ts:456-566` — doResolve()
- `server/src/meta/services/DuelSettlementService.ts` — settle()

**Решение:** Перенести списание билетов в `DuelSettlementService.settle()` — в одну DB-транзакцию с применением результата боя.

Шаги:
1. Убрать `ticketWalletService.deduct()` из REST-endpoints `/hunt/start` и `/raid/start`
2. Оставить pre-check баланса в REST (чтобы не создавать комнату зря)
3. Передать `ticketCost` в DuelRoom через roomOptions → `DuelCoordinator` → `DuelRoomOptions`
4. В `DuelSettlementService.settle()` добавить `ticketWalletService.deduct()` внутрь PG-транзакции
5. Убрать рефанд из catch-блока в surprise.ts (больше не нужен)

---

### BUG-3: Рассинхрон — показываются чужие результаты (HIGH)

**Симптом:** "Иногда вместо результатов моего нападения показывают результат нападения НА меня."

**Вероятная причина:** Журнал содержит записи от серверных атак ботов на игрока. Клиент видит свежие записи и путает их со своими действиями. Подтверждается скриншотом: "💔 Поражение от Болтай_676" появляется в журнале без участия игрока.

**Файлы:**
- `client/src/services/DuelClient.ts` — singleton-сигналы
- `client/src/ui/components/BattleResultScreen.tsx` — отображение

**Решение:**
1. В `BattleResultScreen` добавить проверку `duelResult.value.duelId === expectedDuelId`
2. В `DuelClient` хранить `currentDuelId` для фильтрации результатов

---

### BUG-4: Журнал показывает результаты "прерванных" боёв (MEDIUM)

**Симптом:** "Охота → соединение прервано → в журнале появилась запись о победе/поражении."

**Первопричина:** Сервер продолжает resolve после дисконнекта (корректное server-authority поведение). Бой решается авто-действиями, результат в БД. Клиент не получает RESULT (WS закрыт).

**Файлы:**
- `server/src/rooms/DuelRoom.ts:193-207` — onLeave → авто-действие
- `client/src/services/DuelClient.ts:126-132` — onLeave → "соединение прервано"

**Решение:**
1. Добавить REST-endpoint `GET /surprise/duel/result/:duelId` — получить результат завершённого боя
2. Клиент: при "соединение прервано" → запросить результат через REST → показать реальный исход
3. При возврате на главный экран — вызвать bootstrap для актуализации данных

---

### BUG-5: Задержка боя 4 секунды (LOW)

**Симптом:** Бои длятся слишком долго из-за эмуляции ожидания онлайн-игрока.

**Решение:** Уменьшить таймауты фаз DefenderWaitConnect/DefenderChoice для ботов/оффлайн до 1-2с.

---

## Часть B — Баги бонусной системы

### BUG-6: VIP-бонус массы ×1.5 вместо ×2 (HIGH)

**Симптом:** На экране атаки отображается "Награда за победу: +116 г (×1.5)" при активном VIP. По GDD 1.0.2 VIP должен давать ×2.

**Первопричина:** В `config/balance.json:77` значение `vipGainBonus: 0.5` — то же, что и `premiumGainBonus`. По GDD VIP должен быть `1.0` (×2).

**Файлы:**
- `config/balance.json:75-78` — `premium.vipGainBonus`
- `server/src/meta/services/DuelResolver.ts:166-170` — применение бонуса
- `client/src/ui/components/BattleAttackerScreen.tsx` — отображение множителя

**Решение:**
Изменить `config/balance.json`:
```json
"premium": {
  "premiumGainBonus": 0.5,
  "vipGainBonus": 1.0
}
```

---

### BUG-7: Comeback — нужен конфиг-флаг для Лиги Сюрпризов (MEDIUM)

**Симптом:** Comeback-бонус работает во всех лигах. По GDD изначально предполагался только для Лиги роста. Оператор решил оставить как есть, но нужен конфиг-флаг.

**Текущее поведение (код корректен):**
- `EggProfileService.isComebackActive()` — проверяет ОБА условия: таймер И счётчик ✓
- `DuelResolver.applyGainBonuses()` — применяет без ограничения по лиге
- Таймер: 30 мин, счётчик: 5 побед — оба в конфиге ✓

**Файлы:**
- `config/balance.json:69-73` — секция comeback
- `server/src/meta/services/DuelResolver.ts:160-163` — применение comeback

**Решение:**
1. Добавить в `config/balance.json` поле `"comebackInSurpriseLeague": true`
2. В `DuelResolver.applyGainBonuses()` добавить проверку лиги:
   ```typescript
   if (comebackActive && (winnerLeague === League.Growth || config.comebackInSurpriseLeague)) {
     bonusSum += (comebackMultiplier - 1)
   }
   ```

---

### BUG-8: Premium потенциально перетирает VIP (MEDIUM — расследование)

**Симптом:** Оператор сообщает, что "премиум перетирает VIP и игрок получает более низкий бонус".

**Анализ кода:** Код выглядит корректным:
- `PremiumService.grantPremium()` — при активном VIP добавляет время к VIP ✓
- `DuelResolver` — VIP проверяется первым (строка 166) ✓
- `DuelSettlementService` — VIP шанс на приз проверяется первым (строка 101) ✓

**Возможные причины:**
- С `vipGainBonus: 0.5` и `premiumGainBonus: 0.5` бонус одинаковый → невозможно отличить по результату (BUG-6 закроет это)
- Premium работает только в Growth, VIP — везде. Если VIP-игрок в Surprise не получал бонус — это мог быть баг, но код проверяет корректно
- Race condition при грантинге: между `isVip()` и UPDATE может измениться состояние (маловероятно)

**Решение:** После фикса BUG-6 (VIP→×2, Premium→×1.5) бонус будет отличаться, что позволит однозначно верифицировать. Написать тест, проверяющий приоритет VIP над Premium.

---

## План реализации

### Приоритет 1 — Билеты + Lock (BUG-1 + BUG-2) — CRITICAL

**Задачи:**
1. Перенести списание билетов из REST в `DuelSettlementService.settle()`
   - `server/src/meta/routes/surprise.ts` — убрать deduct из hunt/start и raid/start, оставить pre-check
   - `server/src/meta/services/DuelSettlementService.ts` — добавить deduct в PG-транзакцию
   - `server/src/rooms/DuelRoom.ts` — прокинуть ticketCost через `DuelRoomOptions`
   - `server/src/meta/services/DuelCoordinator.ts` — принять и передать ticketCost
2. Safety-таймер для lock (15с) + снизить `ACTIVE_DUEL_TTL_MS` до 30с
   - `server/src/meta/services/DuelCoordinator.ts`

### Приоритет 2 — Конфиг бонусов (BUG-6 + BUG-7)

**Задачи:**
3. Поменять `vipGainBonus` на `1.0` в `config/balance.json`
4. Добавить `comebackInSurpriseLeague: true` в конфиг и проверку в `DuelResolver`
5. Прокинуть новый конфиг-параметр через `DuelConfig` тип → `DuelRoom` → `DuelResolver`

### Приоритет 3 — Reconnect-safety (BUG-3 + BUG-4)

**Задачи:**
6. REST-endpoint `GET /surprise/duel/result/:duelId`
   - `server/src/meta/routes/surprise.ts` — новый endpoint
7. Клиент: fallback-запрос при disconnect + фильтрация по duelId
   - `client/src/services/DuelClient.ts`
   - `client/src/ui/components/BattleResultScreen.tsx`
   - `client/src/ui/components/BattleWaitScreen.tsx`

### Приоритет 4 — UX (BUG-5)

**Задачи:**
8. Сократить таймауты фаз для ботов/оффлайн до 1-2с
   - `server/src/rooms/DuelRoom.ts`

### Отдельная задача (следующий спринт)

9. Показывать статусы VIP/Premium/Comeback в профиле: время действия, справка, кнопка "Купить VIP"
   - `client/src/ui/components/ProfileScreen.tsx`

---

## Ключевые файлы для изменения

| Файл | Изменения |
|------|-----------|
| `config/balance.json` | `vipGainBonus: 1.0`, `comebackInSurpriseLeague: true` |
| `server/src/meta/routes/surprise.ts` | Убрать deduct, добавить GET /duel/result |
| `server/src/meta/services/DuelSettlementService.ts` | Добавить deduct в PG-транзакцию |
| `server/src/meta/services/DuelCoordinator.ts` | Safety-таймер 15с, TTL 30с, ticketCost |
| `server/src/meta/services/DuelResolver.ts` | Проверка лиги для comeback |
| `server/src/rooms/DuelRoom.ts` | ticketCost в opts, таймауты ботов |
| `client/src/services/DuelClient.ts` | Fallback REST-запрос при disconnect |
| `client/src/ui/components/BattleResultScreen.tsx` | Фильтрация по duelId |
| `client/src/ui/components/BattleWaitScreen.tsx` | Reconnect UI |
| `shared/` | Типы: `DuelConfig`, `DuelRoomOptions` — ticketCost, comebackInSurpriseLeague |

---

## Верификация

1. `npm run build` — сборка без ошибок
2. `npm run test` — все тесты проходят
3. Ручное тестирование:
   - Охота → убить WS-соединение → lock снялся за 15-30с, билеты НЕ списались
   - Охота → успешный бой → билеты списались ровно на huntCost
   - Охота → дисконнект при resolve → результат доступен через REST
   - Несколько быстрых кликов "Охота" → нет дублей списания
   - VIP-игрок нападает → на кнопке "Атаковать" бонус ×2, не ×1.5
   - Premium-игрок (без VIP) нападает в Growth → ×1.5; в Surprise → без бонуса
   - Comeback + VIP → ×3 (comeback ×2 + VIP ×1 суммируются: 1 + 1.0 + 1.0 = 3.0)

---

## Примечания

- Предложение Михаила "снимать билет после успешной охоты" — реализуем как списание в settlement-транзакции.
- Атаки ботов (33% вероятность ответной атаки) — штатное поведение, записи в журнале корректны.
- UI статусов в профиле — отдельная задача на следующий спринт.
