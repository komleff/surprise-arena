# Статус проекта

**Обновлён:** 2026-03-30

## Текущее состояние

- Проект: Surprise Arena v0.2.0
- Ветка: master (PR #20 merged, PR #21 ожидает merge)
- Фаза: **Sprint 5 complete — ручное тестирование завершено**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Деплой

- VPS: 72.56.235.153 (Ubuntu 22.04, 2 ГБ RAM)
- Домены: surprise-arena.overmobile.space, surprise-arena.u2game.space
- SSH: `ssh -i ~/.ssh/deploy_key root@72.56.235.153` (пользователь `ai` создан)

## Открытые issues (17)

### P2 (7):
- 5u7: кнопка «Войти» в профиле гостя
- n40: defender incoming reactive flow
- pzh: server-side consume + reconcile
- yrg: время действия VIP/Premium/Comeback в профиле
- ujl: hide/buy 500 → 400 (fixed in PR #21)
- dy1: UX укрытия — показывать статус вместо ошибки
- udn: в журнале показывать фигурку при поражении

### P3 (8):
- 1sm: collection mobile width (Galaxy S25)
- 452, 4c1, 70z, 85n, 9xk, wfq
- mcn: Date-нормализация helper
- pwn: regression-тесты для shelter/ads/matchmaker

### P4 (1):
- n90: PlatformAdapter notify-методы

---

## Таймлайн

| Дата | Задача | PR |
|------|--------|-----|
| 2026-03-27 | Инициализация + документация + пайплайн | PR #1, #2 |
| 2026-03-27 | Sprint 1: полная реализация MVP | PR #3 |
| 2026-03-27 | Sprint 2: интеграция, верификация, CI/CD, E2E | PR #4 |
| 2026-03-28 | Sprint 2: playtesting bugfixes | PR #5 |
| 2026-03-28 | Sprint 3: 20 issues — rounding, security, UX, matchmaking | PR #6 |
| 2026-03-28 | Sprint 3.1: hotfix deadlock, rigged matchmaking, figurines | PR #7 |
| 2026-03-28 | Sprint 3.2: shop, position, journal, shelter, collection, raid flags | PR #8–#13 |
| 2026-03-28 | Sprint 3.3: UI polish + hotfix | PR #14, #15 |
| 2026-03-28 | Sprint 3.4: audit fixes — 8 issues from triple-AI review | PR #17 |
| 2026-03-29 | Release v0.1: deploy infra, production fixes, seed | PR #18 |
| 2026-03-29 | Sprint 4: P0 payment verification + 5 P1 bugfixes | PR #19 |
| 2026-03-30 | Sprint 5: VIP/Premium + rewarded video + manual testing | PR #20 |
| 2026-03-30 | Sprint 5.1: shelter exploit, ads limit, matchmaker, VIP 20% | PR #21 |

## Метрики

| Метрика | Значение |
|---------|----------|
| Тесты | 91 (54 server + 37 shared) |
| PRs | 21 (19 merged, 2 pending) |
| Beads closed | 92 |
| Beads open | 17 |

## Ключевые даты

- 27.03 — первый коммит
- 28.03 — Sprint 3.4, деплой на production
- 29.03 — Release v0.1, Sprint 4
- 30.03 — Sprint 5 + 5.1
- **05.04 — build lock**
- **12.04 — релиз на Яндекс Игры + VK**
