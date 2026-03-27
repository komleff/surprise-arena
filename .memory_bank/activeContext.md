# Активный контекст

**Обновлён:** 2026-03-27

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Активная ветка: master (sprint-2/integration готова к merge, PR #4)
- Фаза: **Sprint 2 завершён, ожидает merge PR #4 + Phase 5 (анимации)**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Что сейчас в работе

- [x] Sprint 1: Phase 0–6 — полная реализация MVP (PR #3, merged)
- [x] Sprint 2: Phase 0–4+6 — интеграция, верификация, CI/CD, E2E
- [x] Sprint 2: 7 раундов ревью — 42 исправления + 7 internal review
- [ ] Merge PR #4 → master
- [ ] Phase 5 — анимации (аниматор → 03.04)

## Последние изменения

- 2026-03-27: Sprint 2 — 7 раундов ревью, 42+ исправления
- 2026-03-27: Internal review: CollectionService table fix, все сервисы на runtimeConfig
- 2026-03-27: JWT fail-closed в production, rewarded 501 в production
- 2026-03-27: E2E: idempotent migration, PostgreSQL type fix, crypto import
- 2026-03-27: GPT-5.4 APPROVED, GPT-5.3-Codex APPROVED, Claude Reviewer APPROVED

## Известные проблемы

- Rewarded/claim: 501 в production (platformAdSignature SDK не реализован)
- Defender не блокируется при параллельных дуэлях
- Timezone: JS UTC vs DB CURRENT_DATE для rewarded daily limit
- Hunt: игрок не восстанавливается в пуле при ошибке startHunt

## Технический долг

- Анимации от аниматора (блокер: 03.04) — P1
- Defender lock при параллельных дуэлях — P1
- Timezone rewarded limit — P2
- Rate limiting на endpoints — P2
- Hunt route: восстановление в пуле — P2
- Structured logger (console.log → pino) — P3
