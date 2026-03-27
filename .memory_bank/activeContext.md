# Активный контекст

**Обновлён:** 2026-03-28

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Активная ветка: sprint-2/integration (PR #4)
- Фаза: **Sprint 2 — bugfix боевого цикла, ожидает merge PR #4**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Что сейчас в работе

- [x] Sprint 1: Phase 0–6 — полная реализация MVP (PR #3, merged)
- [x] Sprint 2: Phase 0–4+6 — интеграция, верификация, CI/CD, E2E
- [x] Sprint 2: 7 раундов ревью — 42 исправления + 7 internal review
- [x] Sprint 2: bugfix — бой зависал на «ОЖИДАНИЕ ОТВЕТА» (3 бага)
- [ ] Merge PR #4 → master
- [ ] Phase 5 — анимации (аниматор → 03.04)

## Последние изменения

- 2026-03-28: Fix: бой зависал — doResolve() fire-and-forget, BattleWaitScreen не поллил ошибки, onJoin без автоперехода
- 2026-03-27: Sprint 2 — 7 раундов ревью, 42+ исправления
- 2026-03-27: GPT-5.4 APPROVED, GPT-5.3-Codex APPROVED, Claude Reviewer APPROVED

## Известные проблемы

- Rewarded/claim: 501 в production (platformAdSignature SDK не реализован)
- Defender не блокируется при параллельных дуэлях
- Timezone: JS UTC vs DB CURRENT_DATE для rewarded daily limit

## Технический долг

- Анимации от аниматора (блокер: 03.04) — P1
- Defender lock при параллельных дуэлях — P1
- Timezone rewarded limit — P2
- Rate limiting на endpoints — P2
- Structured logger (console.log → pino) — P3
