# Активный контекст

**Обновлён:** 2026-03-28

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Активная ветка: `sprint-3/phase-1` → PR #6 (ожидает Sprint Final review)
- Фаза: **Sprint 3 завершён (20/21 issues). Ожидание ревью + анимации.**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Что сделано

- [x] Sprint 1: полная реализация MVP (22 серверных модуля, 16 клиентских, 58 тестов) — PR #3
- [x] Sprint 2: интеграция, верификация, CI/CD, E2E, playtesting — PR #4, #5
- [x] Sprint 3 фаза 1: округление массы, экран результата по ТЗ, comeback pipeline, награда на экране боя, контракты, ESM imports — 7 issues
- [x] Sprint 3 фаза 2: joinToken верификация (per-participant), minTargetWeight 150г, defender lock — 3 issues
- [x] Sprint 3 фаза 3: auto-defend 2-3с, боты 67/33, BottomNav в ScreenManager, revenge только в журнале, Рейд→Рейтинг, Боевой пропуск — 7 issues
- [x] Sprint 3 фаза 5: магазин за осколки, zero-reward message, pool recovery — 3 issues
- [x] Ревью: 3 раунда (Copilot + GPT-5.4 + Codex), 12 замечаний исправлено
- [ ] Sprint 3 фаза 4: анимации (заблокирована — ждём ассеты от Тенгиза)

## PR #6 — Sprint Final review

- Ветка: `sprint-3/phase-1`
- 4 коммита, 22+ файлов, +590 -230
- 73 теста зелёные (37 shared + 36 server)
- Промпты для внешних ревьюеров подготовлены
- Отчёт по исправлениям опубликован в PR

## Оставшиеся задачи (7 open beads)

| P | Issue | Статус |
|---|-------|--------|
| P2 | `o7t` — анимации (6 шт.) | Ждём ассеты от Тенгиза (обещал 29.03) |
| P2 | `do8` — rate limiting | Отложено post-release |
| P2 | `n07` — structured logger | Отложено post-release |
| P2 | `cek` — seat reservation | Не нужно для single-process v1 |
| P2 | `1eg` — timezone UTC vs DB | Edge case, сервер в UTC |
| P2 | `eaw` — Yandex auth name | Проверить при regression |
| P2 | `grj` — test stub fix | Косметика |

## Известные проблемы

- Rewarded/claim: 501 в production (platformAdSignature не реализован)
- formatWeight дублируется в 7 файлах (техдолг)
- applyWin использует свой connection, не PoolClient (техдолг)
- Нет unit-тестов на joinToken rejection, defender lock (техдолг)

## Технический долг

- 7 открытых beads (все P2, отложены)
- Анимации (блокер: ассеты от Тенгиза)
- Unit-тесты на новые security-пути
- formatWeight → shared утилита
