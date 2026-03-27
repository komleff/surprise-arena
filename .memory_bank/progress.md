# Прогресс

**Обновлён:** 2026-03-27

## Завершённые задачи

| Дата | Задача | PR |
|------|--------|----|
| 2026-03-27 | Инициализация проекта через Starter Kit v1.0 | — |
| 2026-03-27 | Реорганизация docs/ по подпапкам (gdd/, architecture/, specs/) | — |
| 2026-03-27 | Заполнение Memory Bank из GDD + Architecture | — |
| 2026-03-27 | Усиление пайплайна: агенты, правила, хуки, review tiers | PR #2 |
| 2026-03-27 | Sprint 1 Phase 0: monorepo, БД, shared types, balance.json | PR #3 |
| 2026-03-27 | Sprint 1 Phase 1: формулы (37 тестов), контракты, EggProfileService | PR #3 |
| 2026-03-27 | Sprint 1 Phase 2: экономика + боевой пайплайн (DuelResolver 21 тест) | PR #3 |
| 2026-03-27 | Sprint 1 Phase 3: 8 сервисов + REST API (14 маршрутов) | PR #3 |
| 2026-03-27 | Sprint 1 Phase 4: клиент ядро + бой (6 экранов, DuelClient) | PR #3 |
| 2026-03-27 | Sprint 1 Phase 5: 7 вторичных экранов + VKAdapter + ShopService | PR #3 |
| 2026-03-27 | Sprint 1 Phase 6: guest mode, Colyseus entry, auth flow | PR #3 |
| 2026-03-27 | 6 раундов ревью: 35 исправлений (GPT-5.4 + Codex + Copilot) | PR #3 |

## Метрики Sprint 1

| Метрика | Значение |
|---------|----------|
| Серверных модулей | 22 |
| Клиентских компонентов | 16 |
| Shared-файлов | 7 |
| Тестов | 58 (37 formula + 21 DuelResolver) |
| Клиентский бандл | 185 kB (49 kB gzip) |
| Раундов ревью | 6 |
| Исправлений по ревью | 35 |

## Планы (Sprint 2)

- [ ] E2E тестирование с реальной PostgreSQL
- [ ] Yandex/VK серверная верификация токенов
- [ ] Интеграция анимаций (аниматор → 03.04.2026)
- [ ] Платформенные сборки (Yandex, VK)
- [ ] Синхронизация RuntimeConfig ↔ balance.json
- [ ] Перевод английских комментариев на русский
- [ ] CI/CD (GitHub Actions)
- [ ] Build lock: 05.04.2026
- [ ] Релиз: 12.04.2026

## Известные проблемы

- RuntimeConfig не совпадает с balance.json (нужен маппер)
- TicketWalletService: конфиг захардкожен
- Английские комментарии в файлах из slime-arena
