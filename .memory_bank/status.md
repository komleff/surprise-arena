# Статус проекта

**Обновлён:** 2026-04-02

## Текущее состояние

- Проект: Surprise Arena v0.3.0
- Ветка: master (PR #32 — восстановление и усиление пайплайна)
- Фаза: **Pipeline v2.0 — восстановление + SuperFlow/SuperPowers практики**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Деплой

- VPS: 72.56.235.153 (Ubuntu 22.04, 2 ГБ RAM)
- Домены: surprise-arena.overmobile.space, surprise-arena.u2game.space
- SSH: `ssh -i ~/.ssh/deploy_key ai@72.56.235.153`

## Sprint 6 (PR #22, merged)

### Синхронизация боёв (BUG-1 + BUG-2 — CRITICAL)
- Safety-таймер 20с + TTL 60с для lock (было 120с)
- Reserve/refund паттерн: deduct в REST, refund в safety-таймере и handleResolveFatalError
- Online/offline provenance в matchmaker (fromOnlinePool)

### Бонусная система (BUG-6 + BUG-7 + BUG-8 — HIGH)
- VIP бонус vipGainBonus 0.5 → 1.0 (×2 по GDD)
- Конфиг-флаг comebackInSurpriseLeague
- VIP приоритет над Premium (тест)

### Reconnect-safety (BUG-3 + BUG-4 — MEDIUM)
- Фильтрация WS-результатов по duelId
- REST endpoint GET /duel/result/:duelId + fallback с retry
- Deferred: figurine в REST fallback (требует миграции БД)

### UX (BUG-5 — LOW)
- Задержка ботов 2-3с → 1-2с

### Ревью: 3 раунда (Claude + GPT-5.4 + GPT-5 Codex + Copilot), 7 коммитов

## Открытые issues (19 + deferred)

### P1 (2 — критичные, в работе)

- GH#25: укрытие не блокирует охоту и не снимается после атаки; UI рассинхрон
- GH#26: дуэль — нажатие «Атака» сразу показывает «Отступление», поражение

### P2 (7)

- 5u7: кнопка «Войти» в профиле гостя
- n40: defender incoming reactive flow
- pzh: server-side consume + reconcile
- yrg: время действия VIP/Premium/Comeback в профиле
- ujl: hide/buy 500 → 400
- dy1: UX укрытия — показывать статус вместо ошибки
- udn: в журнале показывать фигурку при поражении

### P3 (8):
- 1sm: collection mobile width (Galaxy S25)
- 452, 4c1, 70z, 85n, 9xk, wfq
- mcn: Date-нормализация helper
- pwn: regression-тесты для shelter/ads/matchmaker

### P4 (1):
- n90: PlatformAdapter notify-методы

### Deferred из Sprint 6:
- figurine в REST fallback /duel/result — требует миграции БД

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
| 2026-03-31 | Sprint 6: синхронизация боёв + бонусы + reconnect-safety | PR #22 |
| 2026-03-31 | Pipeline v1.1: скилл, оптимизация контекста | PR #23 |
| 2026-03-31 | Release v0.3.0: deploy + testing + docs + VIP dev button | PR #24 |
| 2026-04-01 | GH#25+GH#26: серверная валидация укрытия + UI синхронизация | PR #28-#30 |
| 2026-04-02 | Pipeline v2.0: восстановление правил, SuperFlow/SuperPowers, хуки | PR #32 |

## Метрики

| Метрика | Значение |
|---------|----------|
| Тесты | 91+ |
| PRs | 32 |
| Beads closed | 92+ |
| Beads open | 17 + deferred |

## Ключевые даты

- 27.03 — первый коммит
- 28.03 — Sprint 3.4, деплой на production
- 29.03 — Release v0.1, Sprint 4
- 30.03 — Sprint 5 + 5.1
- 31.03 — Sprint 6, Pipeline v1.1
- **05.04 — build lock**
- **12.04 — релиз на Яндекс Игры + VK**
