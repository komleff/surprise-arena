# Прогресс

**Обновлён:** 2026-03-27

## Завершённые задачи

| Дата | Задача | PR |
|------|--------|----|
| 2026-03-27 | Инициализация проекта через Starter Kit v1.0 | — |
| 2026-03-27 | Документация + Memory Bank + пайплайн | PR #2 |
| 2026-03-27 | Sprint 1 Phase 0–6: полная реализация MVP | PR #3 |
| 2026-03-27 | Sprint 1: 6 раундов ревью, 35 исправлений | PR #3 |
| 2026-03-27 | Sprint 2 Phase 0: wiring 4 stub endpoints + RewardedAdService | PR #4 |
| 2026-03-27 | Sprint 2 Phase 1: ConfigLoader (balance.json → RuntimeConfig) | PR #4 |
| 2026-03-27 | Sprint 2 Phase 2: Yandex/VK HMAC верификация (fail-closed) | PR #4 |
| 2026-03-27 | Sprint 2 Phase 3: CI/CD + E2E тесты (8 scenarios) | PR #4 |
| 2026-03-27 | Sprint 2 Phase 4: платформенные сборки (build:yandex/vk) | PR #4 |
| 2026-03-27 | Sprint 2 Phase 6: polish + internal review (configs → runtimeConfig) | PR #4 |
| 2026-03-27 | Sprint 2: 7 раундов ревью, 42+ исправления | PR #4 |
| 2026-03-28 | Fix: бой зависал на «ОЖИДАНИЕ ОТВЕТА» — 3 бага (doResolve fire-and-forget, error polling, onJoin auto-transition) | PR #4 |

## Метрики

### Sprint 1
| Метрика | Значение |
|---------|----------|
| Серверных модулей | 22 |
| Клиентских компонентов | 16 |
| Тестов | 58 |
| Раундов ревью | 6 |
| Исправлений | 35 |

### Sprint 2
| Метрика | Значение |
|---------|----------|
| Новых модулей | 4 (RewardedAdService, ConfigLoader, YandexVerifier, VKVerifier) |
| Тестов | 71 unit + 8 E2E = 79 |
| Раундов ревью | 7 (+ 1 internal) |
| Исправлений | 42+ |

### Суммарно
| Метрика | Значение |
|---------|----------|
| Серверных модулей | 26 |
| Клиентских компонентов | 16 |
| Тестов | 81 (73 unit + 8 E2E) |
| Раундов ревью | 14 |
| Исправлений по ревью | 80+ |
| Клиентский бандл | 185 kB (49 kB gzip) |

## Beads — открытые

| ID | P | Задача |
|----|---|--------|
| surprise-arena-o7t | P1 | Интеграция анимаций (блокер: 03.04) |
| surprise-arena-yh0 | P1 | Defender lock: параллельные дуэли |
| surprise-arena-1eg | P2 | Timezone rewarded limit |
| surprise-arena-do8 | P2 | Rate limiting на endpoints |
| surprise-arena-cxq | P2 | Hunt: восстановление в пуле при ошибке |
| surprise-arena-sk9 | P3 | CollectionService верификация после merge |
| surprise-arena-n07 | P3 | Structured logger (console.log → pino) |

## Beads — закрытые (Sprint 2)
| ID | Задача |
|----|--------|
| surprise-arena-02n | TicketWalletService config |
| surprise-arena-uwm | CI/CD pipeline |
| surprise-arena-i8t | Перевод комментариев |
| surprise-arena-hhm | RuntimeConfig sync |
| surprise-arena-744 | Yandex/VK верификация |
| surprise-arena-wd9 | E2E тесты |
| surprise-arena-nc7 | Идемпотентная миграция |
| surprise-arena-0mb | Платформенные сборки |
| surprise-arena-c4g | platformAdSignature fail-closed |

## Ключевые даты
- 03.04.2026 — аниматор сдаёт ассеты
- 05.04.2026 — build lock
- 12.04.2026 — релиз на Яндекс Игры + VK
