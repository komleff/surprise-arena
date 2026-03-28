# Sprint 3 — Build Lock Readiness

## Context

Спринты 1-2 завершены и смержены. Прототип играбелен end-to-end. До build lock (05.04) — 8 дней. До релиза (12.04) — 15 дней. Цель спринта: закрыть критические баги, обеспечить безопасность и UX-polish, интегрировать анимации.

**Бюджет:** 28.03 — 05.04 | Один поток разработки (sequential)
**Анимации от аниматора:** 29.03 (Тенгиз обещал), fallback 03.04

---

## Скоуп спринта: 21 issue (+ закрытие zm6)

### Фаза 1: Фундамент — P0 + контракты (28-29.03) `~S-M`

Округление — P0, затрагивает 4+ модуля. Без него все последующие фиксы работают с дробными числами. Контракт и ESM-фикс — разблокируют стабильную разработку и тесты.

| # | Issue | Что делать | Effort |
|---|-------|-----------|--------|
| 1 | `8jm` P0 | Округление массы/дельт: `shared/formula.ts`, `DuelResolver`, `DuelSettlementService`, клиент `formatWeight` | M |
| 2 | `wo2` P1 | **Плейтест:** потерянная масса без минуса (127.749... вместо -128). Добавить знак `-` для потерь в `BattleResultScreen`. Дробность решается через `8jm` | S |
| 3 | `zx7` P1 | **Плейтест:** нет награды при проигрыше с выбором attack. Проверить `DuelResolver` — начисление reward атакующему при проигрыше. Проверить `BattleResultScreen` — отображение reward | M |
| 4 | `a9h` P1 | **Плейтест:** Streak x2 не удваивает массу + счётчик не списывается за победы (должен: 5→4→3). Не списывать за проигрыши. Добавить **countdown-таймер** 30 мин в строку бонуса | M |
| 5 | `5rw` P1 | **Плейтест:** экран боя не показывает потенциальную награду за победу. По ГДД игрок должен видеть +Xг рядом с кнопкой атаки | S |
| 6 | `7p0` P1 | Синхронизация `HuntStartResponse`: привести server + shared к единому формату | S |
| 7 | `jl4` P1 | Заменить dynamic `import()` на статический import в `DuelRoom.ts` | S |

**Верификация:** `npm run build && npm run test` — формулы целые, потери со знаком минус, reward при attack+lose, streak x2 работает и декрементится.

### Фаза 2: Безопасность + Matchmaking (29-31.03) `~M`

Security-уязвимость (role hijack) от GPT-5.4, zero-gain victory для online, defender lock — все must-fix.

| # | Issue | Что делать | Effort |
|---|-------|-----------|--------|
| 8 | `ebc` P1 sec | joinToken при создании комнаты, проверка в `onJoin` против `attackerId`/`defenderId` | M |
| 9 | `wmq` P1 | Фильтрация 100g-целей в online matching: `minTargetWeight = minWeight + ceil(minWeight * lossPct)` | S |
| 10 | `yh0` P1 | Добавить `activeDuelKey(defender.id)` для non-bot defenders в `DuelCoordinator` | M |

**Верификация:** unit-тесты на joinToken, отказ 100g-цели, параллельный duel-lock.

### Фаза 3: Defender Flow + Client UX (31.03 — 02.04) `~M`

Defender live flow — ключевое решение оператора (см. ниже). Bottom nav — требование ТЗ.

| # | Issue | Что делать | Effort |
|---|-------|-----------|--------|
| 11 | `1mh` P1 | **Auto-defend-only для v1** :white_check_mark: РЕШЕНО. Таймер стартует с 10с (как для онлайн), но через 2-3с (на отметке 8-7с) бой начинается — якобы противник досрочно ответил. `zm6` решается этим же фиксом | S |
| 12 | `euu` P1 | `BottomNav` компонент в `ScreenManager`, скрывать на боевых экранах | M |
| 13 | `0yd` P2 | Унифицировать bot ID + **пересмотр Revenge-логики**: (1) добавить `isBot` в `DuelSnapshot`; (2) Revenge доступен **только в журнале проигранных боёв, когда на НАС напали** (не когда мы сами атаковали через Охоту/Рейд и проиграли); (3) Для ботов revenge недоступен; (4) Для онлайн-ответчиков — добавим позже с live defender flow | M |
| 14 | `750` P2 | **Боты 67/33** :white_check_mark: РЕШЕНО. 67% defend, 33% attack — добавить рандом в `DuelRoom` bot logic | S |
| 15 | `fa7` P2 | Кнопка Рейд → **Рейтинг** на MainScreen, доступна всем (вкл. неавторизованных). Рейд (атака) — только >= 300г | S |
| 16 | `opc` P2 | Добавить **задизейбленную** кнопку «Боевой пропуск» на MainScreen (placeholder) | S |

**Верификация:** bottom nav на всех экранах кроме боя; revenge только в журнале входящих проигранных боёв; боты иногда атакуют (~1/3).

### Фаза 4: Анимации (29.03 — 01.04) `~L`

Тенгиз обещал ассеты **29.03** (ранее 03.04). Если приходят вовремя — интегрируем сразу параллельно с фазой 2. Если задержка — fallback на старый срок.

| # | Issue | Что делать | Effort |
|---|-------|-----------|--------|
| 17 | `o7t` P1 | Интеграция 6 анимаций в `BattleResultScreen`: Spine/spritesheet, маппинг outcome→animation, skip, fallback | L |

### Фаза 5: Стабилизация + Build Lock (04-05.04) `~S-M`

| # | Issue | Что делать | Effort |
|---|-------|-----------|--------|
| 18 | `zi4` P1 | **Плейтест:** магазин — не работает покупка билетов за хард-валюту. Проверить `ShopScreen`, `PlatformAdapter.purchase()`, серверный endpoint | M |
| 19 | `3m5` P2 | Показать "Цель на минимальной массе" вместо "Победа!" при `weightDelta == 0` | S |
| 20 | `cxq` P2 | Восстановление игрока в пуле при ошибке `startHunt` | S |
| — | Regression | Полный E2E: auth → hunt → battle → result → journal | M |

---

## Отложено (6 issues)

| Issue | Причина |
|-------|---------|
| `cek` P2 | Seat reservation — не нужно для single-process v1 |
| `do8` P2 | Rate limiting — Яндекс/VK ограничивают трафик, добавить post-launch |
| `1eg` P2 | Timezone — edge case, сервер в UTC, добавить `SET timezone='UTC'` post-launch |
| `eaw` P2 | Yandex auth name — проверить при regression, возможно баг на стороне клиента |
| `n07` P3 | Structured logger — tech debt, console.log работает для launch |
| `grj` P3 | Test stub fix — косметика, исправить при касании DuelRoom.test.ts |

---

## Решения оператора

### :white_check_mark: Defender flow → Auto-defend-only с фейковым таймером 2-3с. `1mh` + `zm6` решаются одним фиксом.
### :white_check_mark: Боты → 67/33 defend/attack. `750` включён в спринт (фаза 3)

### Открытый вопрос: Формат анимаций (`o7t`) — до 01.04

Подтвердить формат от аниматора (Spine JSON / spritesheet / Lottie) для подготовки загрузчика.

---

## Риски

| Риск | P | Митигация |
|------|---|-----------|
| Аниматор не сдаст 03.04 | Средн. | Placeholder emoji как production-ready backup |
| Округление (8jm) сломает тесты | Выс. | Обновить expected values одновременно с фиксом |
| joinToken (ebc) сломает connect flow | Средн. | Сначала optional, потом mandatory |
| Не хватит времени на анимации | Средн. | Анимации — единственный допустимый "incomplete" при lock |

---

## Timeline

```
28.03 (сб) ── Ф1: 8jm (округление), wo2 (экран результата по ТЗ), zx7 (reward), a9h (streak), 5rw (награда на экране боя)
29.03 (вс) ── Ф1→Ф2: 7p0, jl4, ebc (security) | Ф4: o7t если ассеты от Тенгиза пришли
30.03 (пн) ── Ф2: wmq (100g), yh0 (defender lock)
31.03 (вт) ── Ф3: 1mh (auto-defend с таймером 10→8с), euu (bottom nav)
01.04 (ср) ── Ф3: 0yd (bot ID + revenge), 750 (боты 67/33)
02.04 (чт) ── Ф4: o7t (если ассеты не пришли 29.03)
03.04 (пт) ── Ф5: zi4 (магазин), 3m5, cxq
04.04 (сб) ── Ф5: стабилизация, regression
05.04 (вс) ── BUILD LOCK — финальная сборка
```

## Ключевые файлы

- `shared/src/surprise/formula.ts` — округление формул (8jm)
- `server/src/rooms/DuelRoom.ts` — security (ebc), ESM fix (jl4), defender flow (1mh/zm6), bot ID (0yd)
- `server/src/meta/services/DuelCoordinator.ts` — joinToken (ebc), defender lock (yh0), pool recovery (cxq)
- `server/src/meta/services/HuntMatchmaker.ts` — 100g filter (wmq), defender lock (yh0)
- `client/src/ui/screens/ScreenManager.tsx` — bottom nav (euu), animation mount (o7t)
- `client/src/ui/screens/BattleResultScreen.tsx` — zero-reward message (3m5), анимации (o7t)
- `shared/src/surprise/contracts.ts` — HuntStartResponse (7p0), DuelSnapshot isBot (0yd)
