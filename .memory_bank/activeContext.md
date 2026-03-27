# Активный контекст

**Обновлён:** 2026-03-27

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Активная ветка: sprint-2/integration (PR #4, APPROVED от GPT-5.4 + Codex)
- Фаза: **Sprint 2 завершён (Phase 0–4+6), ожидает merge PR #4**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Что сейчас в работе

- [x] Sprint 1: Phase 0–6 — полная реализация MVP (PR #3, merged)
- [x] Sprint 2: Phase 0 — wiring 4 stub endpoints + RewardedAdService
- [x] Sprint 2: Phase 1 — ConfigLoader (balance.json → RuntimeConfig)
- [x] Sprint 2: Phase 2 — Yandex/VK HMAC верификация (fail-closed)
- [x] Sprint 2: Phase 3 — CI/CD + E2E тесты (8 scenarios)
- [x] Sprint 2: Phase 4 — платформенные сборки (build:yandex, build:vk)
- [x] Sprint 2: Phase 6 — polish (комментарии русский, cross-env)
- [x] Sprint 2: 5 раундов ревью — 31 исправление, APPROVED
- [ ] Merge PR #4 → master
- [ ] Sprint 2: Phase 5 — анимации (аниматор → 03.04)

## Последние изменения

- 2026-03-27: Sprint 2 Phase 0–4+6 реализован + 5 раундов ревью (31 исправление)
- 2026-03-27: GPT-5.4 APPROVED + GPT-5.3-Codex APPROVED — PR #4 готов к merge
- 2026-03-27: PR #3 смержен в master — Sprint 1 (35 исправлений по ревью)

## Известные проблемы

- `platformAdSignature` не верифицируется (осознанный TODO, нужен SDK)
- Defender не блокируется при параллельных дуэлях (Architecture допускает, snapshot weights)
- E2E миграция не идемпотентна (tmpfs решает для CI)
- Timezone: JS UTC vs DB CURRENT_DATE для rewarded daily limit

## Технический долг

- platformAdSignature fail-closed в production — P1
- Defender lock при параллельных дуэлях — P1
- E2E setup: идемпотентная миграция — P2
- Timezone rewarded limit — P2
- Анимации от аниматора (блокер: 03.04) — P1
- Платформенные сборки (build:yandex/vk) — P1
