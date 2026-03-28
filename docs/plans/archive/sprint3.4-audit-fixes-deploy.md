# Sprint 3.4 — Audit Fixes (деплой на тестирование)

**Дата:** 28.03.2026
**Цель:** Исправить критичные баги из аудита, деплой на закрытое тестирование UI/геймплея
**Ограничения тестирования:** без монетизации, рекламы, онлайн-участия ответчиков

---

## Задачи спринта (сегодня)

### Волна 1 — Серверные баги (параллельно)

| Beads ID | Задача | Файл | Оценка |
|----------|--------|------|--------|
| surprise-arena-6i6 | F-04: can_revenge=true в settlement | DuelSettlementService.ts | 20 мин |
| surprise-arena-yc2 | F-06: bootstrap через HomeAggregateService | surprise.ts:57-113 | 30 мин |
| surprise-arena-0hc | F-08: shield проверка участия | DuelSettlementService.ts:163-171 | 15 мин |
| surprise-arena-n14 | F-11: touchActivity для shop/hide | surprise.ts routes | 15 мин |
| surprise-arena-9qd | F-16: HourlyPrize к границе часа | HourlyPrizeService.ts | 20 мин |

### Волна 2 — После F-04 (зависимость)

| Beads ID | Задача | Файл | Оценка |
|----------|--------|------|--------|
| surprise-arena-l7z | F-03: revenge списание билетов | surprise.ts:436-554 | 30 мин |

### Волна 3 — Клиентские фиксы (параллельно)

| Beads ID | Задача | Файл | Оценка |
|----------|--------|------|--------|
| surprise-arena-kh1 | F-12: профиль figurineCount | ProfileScreen.tsx | 20 мин |
| surprise-arena-y5r | F-14: shield confirm modal | MainScreen.tsx | 30 мин |

**Итого: ~3 часа → ветка sprint-3.4/audit-fixes → PR → деплой**

---

## Отложено (Sprint 3.5, ~30.03)

| Beads ID | F# | Задача | P |
|----------|-----|--------|---|
| surprise-arena-yw1 | F-01 | Монетизация: валидация платежа | P0 |
| surprise-arena-4jz | F-02 | Flee: подключать защищающегося | P1 |
| surprise-arena-bav | F-05 | GDD: боты 67/33 | P2 |
| surprise-arena-70z | F-07 | Охота: MatchSearchScreen | P3 |
| surprise-arena-qav | F-09 | Rewarded video UI | P2 |
| surprise-arena-n40 | F-10 | Defender incoming screen | P2 |
| surprise-arena-wfq | F-13 | Чужая коллекция | P3 |
| surprise-arena-b3w | F-15 | «Скоро!» popup | P3 |
| surprise-arena-4c1 | F-17 | mass_restore доля потери | P3 |
| surprise-arena-3ea | F-18+19 | GDD v1.0.2 update | P2 |
| surprise-arena-85n | hide routes naming | P3 |
| surprise-arena-01h | UI множитель на кнопке Атака | P2 |
| surprise-arena-452 | F-20 WS naming | P3 |
| surprise-arena-9xk | F-21 analytics.ts | P3 |
| surprise-arena-n90 | F-22 PlatformAdapter notify | P4 |

---

## Архитектурное ревью (справка)

> Полный отчёт: docs/reviews/unified-audit-2026-03-28.md

---

## Контекст

Проверка текущей реализации Surprise Arena на соответствие трём базовым документам (ГДД, Архитектура, ТЗ на экраны) после завершения спринтов 3.1–3.3. Цель — выявить расхождения, пропуски и недокументированные фичи до фиксации билда 05.04.

---

## Результаты проверки

### Область 1: Параметры баланса (balance.json vs GDD)

**Файлы:** `config/balance.json` ↔ GDD разделы 4.2, 7–9, 11–12

| Параметр | GDD | balance.json | Статус |
|----------|-----|-------------|--------|
| surpriseEnterThreshold | 500 | 500 | ✅ |
| surpriseExitThreshold | 300 | 300 | ✅ |
| minWeight | 100 | 100 | ✅ |
| **startWeight** | **100** (GDD 4.2: "Стартовая/минимальная масса = minWeight = 100 г") | **300** | ⚠️ РАСХОЖДЕНИЕ |
| lossPct | 0.35 | 0.35 | ✅ |
| gainRatio | 0.90 | 0.90 | ✅ |
| fleeTaxPct | 0.05 | 0.05 | ✅ |
| defendHoldGainPct | 0.00 | 0.00 | ✅ |
| minChance | 0.025 | 0.025 | ✅ |
| k | 1.0 | 1.0 | ✅ |
| actionShiftAA / AD | 0.0 / -0.30 | 0.0 / -0.30 | ✅ |
| baseFlee / fleeWeightFactor | 0.40 / 0.30 | 0.40 / 0.30 | ✅ |
| attackerChoiceTimeout / responseTimeout | 15 / 20 | 15 / 20 | ✅ |
| maxTickets / startTickets / ticketRegenMinutes | 10 / 5 / 20 | 10 / 5 / 20 | ✅ |
| huntCost | 1 | 1 | ✅ |
| matchNarrowRange / matchWideRange | 0.30 / 0.60 | 0.30 / 0.60 | ✅ |
| minRaidWeight / raidPairCooldownMinutes | 300 / 15 | 300 / 15 | ✅ |
| Стоимости рейда (5/4/3/2) | по GDD 9.2 | совпадает | ✅ |
| hideStepHours / hideStepCost / maxHideDuration / hideCooldownHours | 2/1/8/12 | 2/1/8/12 | ✅ |
| newLeaderShieldHours | 1 | 1 | ✅ |
| comebackFights / comebackTimeout / comebackGainBonus | 5 / 30мин / ×2 | 5 / 30 / 2.0 | ✅ |
| upgradeChance (base/premium/vip) | 5%/10%/15% | 0.05/0.10/0.15 | ✅ |
| battleLogMaxEntries / maxRewardedAdsPerDay | 50 / 5 | 50 / 5 | ✅ |
| leaderboardInactivityHours | 12 | 12 | ✅ |
| hourlyPrize таблица | GDD 9.6 | совпадает | ✅ |
| shop пакеты осколков | GDD 11.1 | совпадает | ✅ |
| shop пакеты билетов | GDD 11.3 | совпадает | ✅ |
| hideResetPriceShards | 25 | 25 | ✅ |
| breakRarity тиры | GDD 7.5 | совпадает | ✅ |

**⚠️ Найдено:** `startWeight: 300` в balance.json ≠ GDD "Стартовая масса = minWeight = 100 г". Новые игроки сразу попадают в буферную зону Лиги сюрпризов. Требуется решение оператора: обновить GDD или изменить конфиг.

---

### Область 2: Формулы (formula.ts vs GDD 7–8)

**Файлы:** `shared/src/surprise/formula.ts` ↔ GDD разделы 7–8

| Функция | GDD раздел | Статус |
|---------|-----------|--------|
| calcWinChance | 8 | ✅ Формула сигмоида совпадает |
| calcFleeSuccess | 7.4 | ✅ |
| calcLoss | 7.1 | ✅ clamp по minWeight |
| calcGain | 7.2 | ✅ unified rule |
| calcFleeTax | 7.4 | ✅ |
| calcDefendHold | 7.3 | ✅ порог удержания 300г |
| getRiskHint / getRewardHint | TZ 1.2 | ✅ пороги совпадают |

**Вердикт:** Все формулы соответствуют спецификации.

---

### Область 3: Боевой flow / DuelRoom FSM

**Файлы:** `server/src/rooms/DuelRoom.ts`, `shared/src/surprise/enums.ts` ↔ Architecture 6.1–6.2

- Фазы: Created → AttackerChoice → DefenderWaitConnect → DefenderChoice → Resolving → Resolved → Closing ✅
- Авто-flee по таймауту нападающего (15с) ✅
- Авто-defend по таймауту защищающегося (20с) ✅
- Токенная авторизация ролей (per-participant joinToken) ✅

**Вердикт:** FSM совпадает с архитектурой.

---

### Область 4: Settlement (DuelResolver + DuelSettlementService)

**Файлы:** `server/src/meta/services/DuelResolver.ts`, `DuelSettlementService.ts` ↔ Architecture 3.4, GDD 6.4

| Проверка | Статус |
|----------|--------|
| Матрица исходов (10 вариантов) | ✅ |
| Разбивание: attack + Лига сюрпризов + поражение | ✅ |
| Перехват flee: isBreak = false (нет фигурки) | ✅ |
| Порог удержания при defend | ✅ |
| defendHoldGainPct = 0 | ✅ |
| Flee: налог → боевая потеря от остатка | ✅ |
| Comeback buff: только для побед, не для ботов | ✅ |
| Атомарная транзакция | ✅ |
| Idempotency (claimDuelSession ON CONFLICT) | ✅ |
| Лига: гистерезис ≥500 → Surprise, <300 → Growth | ✅ |

**⚠️ Найдено:**
1. **Rigged matchmaking** (DuelResolver) — для новых игроков (100–399г) искусственно завышается шанс победы (60–80%). **Не документировано** ни в одном из трёх документов. Требуется либо документировать в TechNotes, либо удалить.
2. **Leader shield FR-12:** Архитектура говорит "не выдаётся, если лидер сменился без участия нового лидера". Требуется проверить, реализована ли эта проверка в settlement (предположительно нет — проверяется только `newLeader.id !== oldLeader.id`).

---

### Область 5: Экономика (билеты, осколки, премиум)

**Файлы:** `server/src/routes/surprise.ts` (revenge route), `TicketWalletService.ts`, `ShardWalletService.ts`, `PremiumService.ts`

**🐛 БАГ: Ответный рейд не списывает билеты.**

GDD 13: "Ответный рейд: **обычная стоимость рейда**, cooldown 15 мин полностью обходится."

Маршрут `/revenge/start` проверяет:
- ✅ Минимальная масса 300г
- ✅ Цель не в укрытии/щите
- ✅ Cooldown обходится
- ❌ **Нет расчёта стоимости рейда по позиции цели**
- ❌ **Нет списания билетов**

Сравнение с `/raid/start`, который корректно считает стоимость и списывает билеты.

---

### Область 6: API маршруты vs Architecture 5.1

**Файлы:** `server/src/routes/surprise.ts` ↔ Architecture 5.1

| Маршрут (Architecture) | Реализация | Статус |
|------------------------|-----------|--------|
| GET /bootstrap | ✅ | |
| POST /hunt/start | ✅ | |
| POST /raid/start | ✅ | |
| POST /revenge/start | ✅ | |
| GET /leaderboard | ✅ | |
| GET /profile/:id | ✅ | |
| GET /journal | ✅ | |
| POST /journal/read | ✅ | |
| **POST /hide/start** | **hide/buy** | ⚠️ Имя не совпадает |
| **POST /hide/extend** | **Не найден** | ⚠️ Отсутствует (возможно объединён с hide/buy) |
| POST /hide/stop | ✅ | |
| GET /shop/catalog | ✅ | |
| POST /shop/buy-shards | ✅ | |
| POST /shop/buy-vip | ✅ | |
| POST /shop/buy-item | ✅ | |
| POST /rewarded/claim | ✅ | |
| GET /collection | ✅ | |

**⚠️ Найдено:**
- `hide/start` → `hide/buy` (переименован)
- `hide/extend` отсутствует как отдельный маршрут

---

### Область 7: Схема БД vs Architecture 4.1

**Файлы:** `server/src/db/migrations/001_initial_schema.sql` ↔ Architecture 4.1

Все 10 surprise-таблиц присутствуют с корректными колонками и индексами. Минорное: `reference_id` в `surprise_shard_transactions` — `VARCHAR(128)` вместо `UUID`, функционально эквивалентно.

**Вердикт:** ✅ Схема соответствует.

---

### Область 8: Shared contracts

**Файлы:** `shared/src/surprise/contracts.ts`, `duel.ts`, `enums.ts`, `index.ts` ↔ Architecture 2.2

| Контракт | Статус |
|----------|--------|
| BootstrapResponse (FR-21) | ✅ |
| LeaderboardEntry | ✅ |
| ProfilePublic | ✅ |
| JournalEntry | ✅ |
| CollectionItem | ✅ |
| ShopCatalog | ✅ |
| DuelSnapshot | ✅ |

**⚠️ Найдено:** `analytics.ts` указан в Architecture 2.2, но **файл отсутствует** в `shared/src/surprise/`. Не критично для функциональности, но расхождение с документацией.

---

### Область 9: Экраны клиента vs TZ-Screens

**Файлы:** `client/src/ui/components/` ↔ TZ-Screens разделы 3.1–3.14

| ТЗ экран | Компонент | Статус |
|----------|----------|--------|
| Загрузка | ScreenManager | ✅ |
| Главный | MainScreen.tsx | ✅ |
| Подтверждение щита | модал в MainScreen | Требует проверки |
| Профиль (свой/чужой) | ProfileScreen.tsx | ✅ |
| Поиск соперника | MatchSearchScreen.tsx | ✅ |
| Бой: нападающий | BattleAttackerScreen.tsx | ✅ |
| Ожидание | BattleWaitScreen.tsx | ✅ |
| Бой: защищающийся | BattleDefenderScreen.tsx | ✅ |
| Результат | BattleResultScreen.tsx | ✅ |
| Рейтинг | LeaderboardScreen.tsx | ✅ |
| Журнал | JournalScreen.tsx | ✅ |
| Коллекция | CollectionScreen.tsx | ✅ |
| Укрытие | HideScreen.tsx | ✅ |
| Магазин | ShopScreen.tsx | ✅ |

Все 13 экранов присутствуют. Детальная проверка каждого компонента (10 вариантов результата, 14 типов карточек журнала, контекстные подсказки) — отдельная задача.

---

## Сводка находок

### 🐛 Баги (требуют исправления)

| # | Находка | Приоритет | Файл |
|---|---------|----------|------|
| B1 | **Revenge не списывает билеты** — GDD 13 требует обычную стоимость рейда | P1 | `server/src/routes/surprise.ts` revenge route |
| B2 | **Leader shield: нет проверки участия** — FR-12 требует проверять, участвовал ли новый лидер в бою | P2 | `DuelSettlementService.ts` |

### ⚠️ Расхождения документация ↔ код

| # | Находка | Действие |
|---|---------|---------|
| D1 | `startWeight: 300` vs GDD "minWeight = 100" | Решение оператора: обновить GDD или конфиг |
| D2 | Rigged matchmaking (60–80% для новичков) — не документировано | Документировать в TechNotes или удалить |
| D3 | `hide/start` → `hide/buy`, `hide/extend` отсутствует | Синхронизировать имена маршрутов или обновить Architecture |
| D4 | `analytics.ts` отсутствует в shared/ | Создать файл или убрать из Architecture |

### ✅ Соответствует документации

- Все 33+ параметра баланса (кроме startWeight)
- Все боевые формулы
- FSM DuelRoom
- Матрица исходов (10 вариантов)
- Разбивание, порог удержания, flee/перехват
- Экономика билетов, осколков, премиума (кроме revenge)
- Схема БД (10 таблиц)
- Shared contracts
- Все 13 экранов клиента

---

## Верификация (выполнена 28.03)

### ✅ B1 подтверждён — revenge НЕ списывает билеты
Прочитан `server/src/meta/routes/surprise.ts` строки 436–554. В revenge route отсутствует:
- Вызов `leaderboardService.getPosition()` для расчёта стоимости
- Вызов `raidService.getRaidCost()`
- Вызов `ticketWalletService.deduct()`
- Refund при ошибке создания боя

Сравнение с raid route (строки 275–430), где всё это присутствует.

### ✅ B2 подтверждён — shield не проверяет участие
Прочитан `DuelSettlementService.ts` строки 163–173. Логика:
```
oldLeader = getTopPlayer() // до боя
// ... settlement ...
newLeader = getTopPlayer() // после боя
if (newLeader && (!oldLeader || newLeader.id !== oldLeader.id))
  setShield(newLeader.id)
```
Нет проверки, что `newLeader.id === input.attackerId || newLeader.id === input.defenderId`.
По FR-12: "не выдаётся, если лидер сменился без участия нового лидера".

### ✅ D2 подтверждён — rigged matchmaking документирован только в коде
Прочитан `DuelResolver.ts` строки 65–258. Функция `getRiggedWinChance`:
- 100–199г: 80% фейковая победа
- 200–299г: 70%
- 300–399г: 60%
- 400+: 0% (честный бой)

При фейковой победе: `defenderWeightDelta = 0`, `isBreak = false`, награда считается по формуле, но защитник не теряет массу. В GDD, Architecture и TZ-Screens этот механизм не упоминается.

### Детальная проверка экранов — отдельная задача

---

## Решения оператора (28.03)

1. **D1 (startWeight):** Оставить `startWeight=300` в конфиге. Обновить GDD — разделить на два параметра.
2. **D2 (rigged matchmaking):** Задокументировать в GDD.
3. **D3 (hide routes):** Создана задача beads surprise-arena-85n. Код не менять.
4. **GDD обновить до версии 1.0.2.**

---

## План обновления GDD до v1.0.2

### Файл: `docs/gdd/GDD-SurpriseArena-v1_0.md`

### Изменение 1: Версия и дата (строки 3–4)

```
Было:  **Версия:** 1.0.1 / **Дата:** 26.03.2026
Стало: **Версия:** 1.0.2 / **Дата:** 28.03.2026
```

### Изменение 2: Раздел 4.2 — разделить startWeight и minWeight (строки 120–126)

Было:

```markdown
| Параметр | Идентификатор | Значение |
|----------|---------------|----------|
| Порог входа | `surpriseEnterThreshold` | 500 г |
| Порог выхода / порог удержания | `surpriseExitThreshold` | 300 г |
| Стартовая / минимальная масса | `minWeight` | 100 г |

Разбивание всегда сбрасывает массу до `minWeight`, что ниже `surpriseExitThreshold`.
```

Стало:

```markdown
| Параметр | Идентификатор | Значение |
|----------|---------------|----------|
| Порог входа | `surpriseEnterThreshold` | 500 г |
| Порог выхода / порог удержания | `surpriseExitThreshold` | 300 г |
| Стартовая масса нового игрока | `startWeight` | 300 г |
| Минимальная масса (после разбивания) | `minWeight` | 100 г |

Новый игрок начинает с `startWeight = 300 г` — на границе буферной зоны Лиги сюрпризов. Разбивание сбрасывает массу до `minWeight = 100 г`, что ниже `surpriseExitThreshold`.
```

### Изменение 3: Новый раздел 12A — Помощь новичкам (после раздела 12, строка 523)

Вставить после `---` в конце раздела 12:

```markdown
## 12A. Помощь новичкам (rigged matchmaking)

Для снижения оттока на старте, игроки с массой менее 400 г получают скрытое повышение шанса победы в охоте. Механизм работает **только в Лиге роста**, не затрагивает рейды и ответные рейды.

| Масса нападающего | Шанс фейковой победы |
|-------------------|----------------------|
| 100–199 г | 80% |
| 200–299 г | 70% |
| 300–399 г | 60% |
| 400+ г | 0% (честный бой) |

Правила фейковой победы:
- защищающийся **не теряет массу** (потеря равна 0);
- нападающий получает награду, рассчитанную по обычной формуле (GDD 7.2);
- разбивание **невозможно** при фейковой победе;
- фигурка **не выпадает**;
- механизм **незаметен** для обоих игроков;
- усиление после разбивания работает с фейковыми победами.

Обоснование: `startWeight = 300 г` помещает нового игрока в буферную зону. Без помощи новичок может быстро потерять массу и застрять на 100 г. Скрытый буст ускоряет прохождение Лиги роста и первый вход в Лигу сюрпризов.

Условие пересмотра: если метрика «среднее число боёв до первого входа в Лигу сюрпризов» < 8, снизить шансы на 10 п.п.
```

### Изменение 4: Глоссарий — добавить термины (строка 623, перед концом таблицы)

Добавить строки:

```markdown
| Стартовая масса | `startWeight` | 300 г — масса нового игрока при первом входе |
| Фейковая победа | — | Скрытый механизм помощи новичкам: победа без потери массы у защищающегося (раздел 12A) |
```

### Изменение 5: Раздел 16 — Закрытые вопросы — добавить строку

```markdown
| `startWeight` = `minWeight`? | **Нет.** `startWeight = 300 г` (буферная зона), `minWeight = 100 г` (после разбивания). Раздельные параметры | 1.0.2 |
```
