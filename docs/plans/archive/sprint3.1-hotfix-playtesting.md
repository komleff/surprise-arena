# Sprint 3.1 — Hotfix + Polish

## Context

Бои сломаны: SETTLEMENT_FAILED при разбивании яйца. Из плейтеста 28.03 также выявлены баги в журнале и коллекции. Тестирование заблокировано до фикса c3y.

**Бюджет:** hotfix — немедленно | polish — до build lock 05.04
**Ветка:** `sprint-3/playtesting`

---

## Скоуп: 4 open + 6 deferred

### Фаза 0: BLOCKER — бои сломаны (немедленно)

| # | Issue | Проблема | Fix | Effort |
|---|-------|----------|-----|--------|
| 1 | `c3y` P1 | SETTLEMENT_FAILED при break: `getPlayerPosition()` ищет игрока в `WHERE league = 'surprise'`, но шаг 2 уже сменил лигу на growth в той же транзакции → 0 rows → position=999 → `getRarityByPosition` может упасть на невалидном конфиге `collection.rarityPositionTiers` | Переместить определение позиции/редкости **ПЕРЕД** обновлением массы (шаг 2), сохранить в переменную. Либо убрать `WHERE league = 'surprise'` из запроса позиции. | S |

**Файлы:** `server/src/meta/services/DuelSettlementService.ts` (строки 75-143)

**Корневая причина:**
1. Шаг 2 (строка 84): `updateWeight()` меняет league на `growth` (масса сброшена до 100г)
2. Шаг 6 (строка 131): `getPlayerPosition()` ищет `WHERE league = 'surprise'` — игрок уже не там
3. Возвращает position=999, `getRarityByPosition(999)` проходит (возвращает `common`)
4. Но возможен краш на уровне `runtimeConfig.collection?.rarityPositionTiers` если конфиг не загружен, или на `addFigurineToCollection` если constraint нарушен

**Уточнение:** Фигурка выдаётся только при разбивании в Лиге сюрпризов (attack + surprise + проигрыш). `WHERE league = 'surprise'` корректен — проблема в том, что запрос выполняется ПОСЛЕ смены лиги.

**Рекомендуемый fix:** Определить позицию и редкость ДО шага 2 (перед updateWeight), пока игрок ещё в Surprise:
```
// Перед шагом 2: зафиксировать позицию для фигурки (пока лига ещё surprise)
let breakFigurineRarity: string | null = null
if (outcome.isBreak && outcome.breakSide) {
  const brokenId = outcome.breakSide === 'attacker' ? input.attackerId : input.defenderId
  if (brokenId && !(outcome.breakSide === 'defender' && input.isBotDefender)) {
    const position = await this.getPlayerPosition(client, brokenId)
    breakFigurineRarity = this.getRarityByPosition(position)
  }
}
// Шаг 2: updateWeight (лига меняется на growth)...
// Шаг 6: использовать breakFigurineRarity (уже определена)
```

### Фаза 0.5: Rigged matchmaking — уже реализовано, нужно протестировать

Rigged matchmaking уже закоммичен в ветке `sprint-3/playtesting` (коммит 9d87fef). Правила:
- 100-199г: 80% побед, 200-299г: 70%, 300-399г: 60%, 400+: честно
- Фейковая победа: нападающий получает массу, защитник НЕ теряет
- Журнал защитника НЕ получает запись о фейковом бое

**Статус:** реализовано, нужно протестировать после фикса c3y (бои сейчас сломаны).

### Фаза 1: Journal + Collection polish (после фикса c3y)

| # | Issue | Проблема | Fix | Effort |
|---|-------|----------|-----|--------|
| 2 | `ats` P2 | Журнал: "Противник" вместо имени | `DuelSettlementService.writeBattleLog` не записывает `opponent_name`. Добавить параметр displayName, передать из DuelRoom opts | S |
| 3 | `073` P2 | Коллекция: фигурка не показывается в CollectionScreen | Проверить API `/collection`, CollectionScreen рендер, маппинг figurine_id → название | M |
| 4 | `o7t` P2 | Анимации | Заблокировано до ассетов от Тенгиза | — |

### Deferred (post-release, 12.04)

| Issue | Причина |
|-------|---------|
| `cek` | Seat reservation — не нужно для single-process v1 |
| `do8` | Rate limiting — post-launch |
| `n07` | Structured logger — tech debt |
| `1eg` | Timezone — edge case |
| `eaw` | Yandex auth name |
| `grj` | Test stub fix |

---

## Верификация

1. `npm run build && npm run test` — зелёные
2. Ручной тест: гостевой вход → охота → бой → разбивание → фигурка появляется → коллекция показывает → журнал с именами
3. Нет SETTLEMENT_FAILED при любом исходе боя (win/lose/break/flee)

## Ключевые файлы

- `server/src/meta/services/DuelSettlementService.ts` — fix позиции перед updateWeight, opponent_name в writeBattleLog
- `server/src/rooms/DuelRoom.ts` — передать displayNames в settlement
- `client/src/ui/components/CollectionScreen.tsx` — отображение фигурок
- `client/src/ui/components/JournalScreen.tsx` — delta=0 текст (уже исправлен)
