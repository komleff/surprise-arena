# Активный контекст

**Обновлён:** 2026-03-31

## Текущее состояние

- Проект: Surprise Arena v0.2.0
- Ветка: master (PR #22 ожидает merge)
- Фаза: **Sprint 6 complete — Sprint Final review APPROVED**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Деплой

- VPS: 72.56.235.153 (Ubuntu 22.04, 2 ГБ RAM)
- Домены: surprise-arena.overmobile.space, surprise-arena.u2game.space

## Sprint 6 (PR #22, ожидает merge)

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

## Открытые issues (17 + deferred)

### P2 (7):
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
- figurine в REST fallback /duel/result — требует миграции БД (добавить figurine_id/rarity в surprise_duel_sessions)
