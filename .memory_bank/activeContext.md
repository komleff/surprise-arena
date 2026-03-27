# Активный контекст

**Обновлён:** 2026-03-28

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Активная ветка: master (Sprint 1 + Sprint 2 merged)
- Фаза: **Прототип играбелен. Подготовка к Sprint 3 (анимации, polish, build lock)**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Что сделано

- [x] Sprint 1: полная реализация MVP (22 серверных модуля, 16 клиентских, 58 тестов) — PR #3
- [x] Sprint 2: интеграция, верификация, CI/CD, E2E, playtesting — PR #4, #5
- [x] Playtesting: полный боевой цикл работает end-to-end
- [x] Ревью: 14+ раундов, 80+ исправлений (GPT-5.4, Codex, Copilot, Claude)

## Что осталось до build lock (05.04)

- [ ] Анимации от аниматора (блокер: 03.04)
- [ ] Округление массы/дельт до целых (P0)
- [ ] Defender live flow (P1)
- [ ] Нижняя навигация на всех экранах (P1)
- [ ] Role verification при подключении к DuelRoom (P1)
- [ ] 17 открытых beads

## Известные проблемы

- Масса/дельты дробные — нужно округление в DuelResolver (P0)
- Bot ID формат: 'bot' vs 'bot_uuid' — revenge кнопка может показаться (P2)
- Rewarded/claim: 501 в production (platformAdSignature не реализован)
- DuelRoom cache не работает multi-process — нужна seat reservation (P2)

## Технический долг

- 17 открытых beads (5 P1, 8 P2, 4 P3)
- Анимации (блокер: 03.04)
- Rate limiting на endpoints
- Structured logger
