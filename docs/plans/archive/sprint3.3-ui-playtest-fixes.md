# Sprint 3.3 Plan — Экраны и геймплей (плейтест-фиксы)

## Context

Sprint 3.2 завершён (PR #8–#13 merged). Плейтест 28.03 выявил 9 open issues — баги экранов, формулы геймплея, UX. Задача: пофиксить критичные баги и доделать UI до build lock 05.04.

---

## Бэклог (экраны + геймплей)

| P | Issue | Тип | Описание |
|---|-------|-----|----------|
| P1 | `92j` | bug | GET /collection 404 — dev-сервер на старом коде |
| P1 | `8sd` | bug | GET /collection 500 — серверная ошибка (mapRow?) |
| P1 | `2o1` | bug | ShopScreen пуст при ошибке GET /shop/catalog |
| P1 | `4by` | bug | Награда +0 г при победе над целью на пороге (300 г) |
| P2 | `yh3` | bug | MainScreen: нет иконок 🎫/💎 для ресурсов |
| P2 | `fq0` | bug | Кнопка Рейд видна для целей на cooldown |
| P2 | `ng3` | feat | Плавающая плашка позиции в рейтинге |
| P2 | `cvx` | bug | Плашка не скользит (зависит от ng3) |
| P2 | `8zn` | bug | JournalScreen: "Ежечасный приз" без указания типа/количества |
| P2 | `o7t` | feat | ~~Анимации~~ — **DEFERRED до 12.04** (нет ассетов) |

---

## Фазы

### Phase 1: P1 баги (сегодня)

Один PR — `sprint-3.3/hotfix`. 4 бага, все независимые.

#### 1a. `92j` — collection 404
**Root cause:** Dev-сервер запущен со старым кодом. Перезапуск решает.
**Fix:** Закрыть как resolved — endpoint уже работает после перезапуска (подтверждено curl 401). Если нет — проверить TypeScript compilation errors.
**Файлы:** нет изменений

#### 1b. `8sd` — collection 500
**Root cause:** Вероятно `mapRow()` падает на данных. `new Date(row.obtained_at as string)` может бросить если `obtained_at` не парсится. Или таблица surprise_collection не создана.
**Fix:** Добавить защитный маппинг в `CollectionService.mapRow()` — safe Date parse. Проверить что таблица создана.
**Файлы:** `server/src/meta/services/CollectionService.ts:89-96`

#### 1c. `2o1` — пустой магазин
**Root cause:** `ShopScreen.tsx:226` — catch только console.error, не показывает ошибку, catalog=null → всё скрыто.
**Fix:** В catch установить `errorMessage.value`. Показать "Ошибка загрузки магазина. Попробуйте позже."
**Файлы:** `client/src/ui/components/ShopScreen.tsx:220-227`

#### 1d. `4by` — награда +0 г (двойной баг)
**Root cause:**
1. Сервер: `calcDefendHold(300, exitThreshold=300)` → loss=0 → gain=0. Корректно по формуле, но бесполезный бой.
2. Клиент: `BattleAttackerScreen.tsx:242` использует `calcLoss()` вместо `calcDefendHold()` — не учитывает порог лиги. Target league доступна в `DuelMsg_TargetInfo.league`.

**Fix клиент:** Если `target.league === 'surprise'`, использовать `calcDefendHold(target.weight, exitThreshold, lossPct, minWeight)` для estimatedGain. Нужно пробросить exitThreshold из конфига (можно захардкодить 300 или взять из bootstrap).
**Fix баланс:** Обсудить с оператором — нужно ли менять exitThreshold или формулу. Пока клиент хотя бы покажет честное "+0 г".
**Файлы:** `client/src/ui/components/BattleAttackerScreen.tsx:240-244`

### Phase 2: P2 UI-фиксы

Один PR — `sprint-3.3/ui-polish`.

#### 2a. `yh3` — иконки ресурсов
**Fix:** Добавить 🎫 перед билетами и 💎 перед осколками в `MainScreen.tsx` resource-bar.
**Файлы:** `client/src/ui/components/MainScreen.tsx:418-429`

#### 2b. `fq0` — кнопка Рейд на cooldown
**Fix:** В `LeaderboardService.getLeaderboard()` добавить bulk-запрос cooldown из `surprise_raid_cooldowns` для текущего requesterId. Добавить `hasCooldown?: boolean` в `LeaderboardEntry`. Клиент дизейблит кнопку.
**Файлы:** `shared/src/surprise/contracts.ts`, `server/src/meta/services/LeaderboardService.ts`, `client/src/ui/components/LeaderboardScreen.tsx`

#### 2c. `3gn` — экран боя: подсказка о фигурке при поражении

**Fix:** На BattleAttackerScreen рядом с кнопкой "Атака" добавить подсказку: "При поражении: [emoji] [rarity] фигурка". Позиция игрока доступна из bootstrap (myPosition), качество — по breakRarity тирам.
**Файлы:** `client/src/ui/components/BattleAttackerScreen.tsx`

#### 2d. `83b` — журнал: кнопка "Рейд" в проигранных записях

**Fix:** В JournalScreen добавить кнопку "Отомстить" / "Рейд" в записях где `type === 'raid_loss'` или аналог (входящее нападение, проигрыш). Кнопка ведёт на профиль атакующего или запускает revenge через `POST /revenge/start`.
**Файлы:** `client/src/ui/components/JournalScreen.tsx`

#### 2d. `8zn` — журнал: тип ежечасного приза

**Fix:** В JournalScreen (или в серверной записи battleLog/hourlyPrize) добавить информацию о типе и количестве приза. Отображать "💎 +N осколков" или "⭐ +N мин премиума".
**Файлы:** `client/src/ui/components/JournalScreen.tsx`, возможно `server/src/meta/services/HourlyPrizeService.ts`

#### 2d. `ng3` + `cvx` — плавающая плашка позиции
**Fix:** Sticky badge в LeaderboardScreen:
- Отслеживать scroll position списка
- Если строка игрока выше viewport → плашка прижата к верху
- Если ниже viewport → прижата к низу
- Если видна → плашка на своём месте (или скрыта)
- Кнопка "scroll to me"
**Файлы:** `client/src/ui/components/LeaderboardScreen.tsx`

### Phase 3: Conditional

#### 3a. `o7t` — анимации
**Условно:** если ассеты придут до 03.04 EOD.
**Файлы:** TBD

---

## PR Strategy

2 PR (+ 1 условный):
1. `sprint-3.3/hotfix` — P1 баги (8sd, 2o1, 4by). Issue 92j закрываем без кода.
2. `sprint-3.3/ui-polish` — P2 UI (yh3, fq0, ng3+cvx)
3. `sprint-3.3/animations` — o7t (условный)

---

## Критические файлы

- `server/src/meta/services/CollectionService.ts` — mapRow safe parse
- `client/src/ui/components/ShopScreen.tsx` — error state на загрузке каталога
- `client/src/ui/components/BattleAttackerScreen.tsx` — estimatedGain с учётом лиги
- `client/src/ui/components/MainScreen.tsx` — иконки ресурсов
- `client/src/ui/components/LeaderboardScreen.tsx` — cooldown flag + sticky badge
- `server/src/meta/services/LeaderboardService.ts` — bulk cooldown query
- `shared/src/surprise/contracts.ts` — hasCooldown field

## Верификация

Для каждого PR:
1. `npm run build` — без ошибок
2. `npm run test` — все тесты
3. Ручная проверка: магазин → коллекция → бой (предсказание) → рейтинг (скролл + cooldown)
