# Активный контекст

**Обновлён:** 2026-03-28

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Активная ветка: `sprint-3/playtesting` → PR #7 (готов к мержу)
- Фаза: **Sprint 3.1 завершён. Бои работают. Плейтест пройден.**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Sprint 3.1 (PR #7) — 11 коммитов

- [x] Deadlock fix: applyWin после COMMIT, getPlayerPosition до updateWeight
- [x] Rigged matchmaking: 80/70/60% фейковые победы для Лиги роста
- [x] Figurine rarity: по позиции в рейтинге, figurineId передаётся клиенту
- [x] Масса игрока на экране боя
- [x] Matchmaker: фильтрация залоченных + DB fallback
- [x] Lock race fix: clearActiveDuel проверяет duelId
- [x] CORS dev: все origin разрешены
- [x] Journal: delta=0 текст исправлен
- [x] Rigged+break конфликт подавлен
- [x] E2E тест обновлён (legendary позиция 1)

## Открытые issues (бэклог Sprint 3.2)

| P | Issue | Описание |
|---|-------|----------|
| P2 | `073` | Коллекция: фигурка не отображается в CollectionScreen |
| P2 | `kfj` | Журнал: opponent_name не записывается |
| P2 | `g9b` | Магазин: покупка за осколки 500 |
| P2 | `n0d` | #— вместо позиции в рейтинге |
| P2 | `ng3` | Плавающая плашка позиции в рейтинге |
| P2 | `xu6` | Скрывать Рейд для недоступных целей |
| P2 | `ynh` | Нет кнопки "Скрыться в укрытии" |
| P2 | `o7t` | Анимации (ждём ассеты) |

## Deferred (post-release 12.04)

6 issues: cek, do8, n07, 1eg, eaw, grj
