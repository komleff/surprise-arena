# Активный контекст

**Обновлён:** 2026-03-28

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Активная ветка: sprint-2/integration (PR #4, готов к merge)
- Фаза: **Sprint 2 завершён — прототип играбелен, PR готов к merge**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Что сделано в Sprint 2

- [x] Phase 0: wiring 4 stub endpoints + RewardedAdService
- [x] Phase 1: ConfigLoader (balance.json → RuntimeConfig)
- [x] Phase 2: Yandex/VK HMAC верификация (fail-closed)
- [x] Phase 3: CI/CD + E2E тесты (8 scenarios)
- [x] Phase 4: платформенные сборки (build:yandex/vk)
- [x] Phase 6: polish (комментарии, configs, cross-env)
- [x] 7+ раундов ревью, 80+ исправлений
- [x] Playtesting: полный боевой цикл работает end-to-end
- [x] Dev tools: seed-players, dev-panel, dev-all.ts
- [ ] Merge PR #4 → master
- [ ] Phase 5: анимации (аниматор → 03.04)

## Playtesting результат

Прототип играбелен в Standalone:
- Guest auth → Main screen → Hunt → Battle → Result → продолжение
- Массообмен работает (при массе цели > minWeight)
- Рейтинг отображается с фейковыми игроками
- Dev-панель: билеты, осколки, масса, сброс lock

## Известные проблемы (beads для Sprint 3)

- Масса/дельты дробные — нужно округление (P0)
- Defender live flow не реализован (P1)
- DuelRoom dynamic require в ESM (P1)
- Нижняя навигация только на MainScreen (P1)
- Боты всегда defend (P2)
- Rate limiting, timezone, structured logger (P2-P3)

## Технический долг

- Анимации от аниматора (блокер: 03.04) — P1
- Defender lock при параллельных дуэлях — P1
- 15 открытых beads для Sprint 3
