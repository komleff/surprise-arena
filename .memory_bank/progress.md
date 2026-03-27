# Прогресс

**Обновлён:** 2026-03-27

## Завершённые задачи

| Дата | Задача | PR |
|------|--------|----|
| 2026-03-27 | Инициализация проекта через Starter Kit v1.0 | — |
| 2026-03-27 | Реорганизация docs/ по подпапкам (gdd/, architecture/, specs/) | — |
| 2026-03-27 | Заполнение Memory Bank из GDD + Architecture | — |
| 2026-03-27 | Усиление пайплайна: агенты, правила, хуки, review tiers | PR #2 |
| 2026-03-27 | Sprint 1 Phase 0–6: полная реализация MVP | PR #3 |
| 2026-03-27 | Sprint 1: 6 раундов ревью, 35 исправлений | PR #3 |
| 2026-03-27 | Sprint 2 Phase 0: wiring 4 stub endpoints + RewardedAdService | PR #4 |
| 2026-03-27 | Sprint 2 Phase 1: ConfigLoader (balance.json → RuntimeConfig) | PR #4 |
| 2026-03-27 | Sprint 2 Phase 2: Yandex/VK HMAC верификация (fail-closed) | PR #4 |
| 2026-03-27 | Sprint 2 Phase 3: CI/CD pipeline + E2E тесты (8 scenarios) | PR #4 |
| 2026-03-27 | Sprint 2 Phase 4: платформенные сборки (build:yandex/vk) | PR #4 |
| 2026-03-27 | Sprint 2 Phase 6: polish (комментарии, cross-env, navigateTo) | PR #4 |
| 2026-03-27 | Sprint 2: 5 раундов ревью, 31 исправление | PR #4 |

## Метрики

### Sprint 1

| Метрика | Значение |
|---------|----------|
| Серверных модулей | 22 |
| Клиентских компонентов | 16 |
| Shared-файлов | 7 |
| Тестов | 58 |
| Раундов ревью | 6 |
| Исправлений по ревью | 35 |

### Sprint 2

| Метрика | Значение |
|---------|----------|
| Новых серверных модулей | 4 (RewardedAdService, ConfigLoader, YandexVerifier, VKVerifier) |
| Тестов | 71 unit + 8 E2E = 79 |
| Раундов ревью | 5 |
| Исправлений по ревью | 31 |

### Суммарно

| Метрика | Значение |
|---------|----------|
| Серверных модулей | 26 |
| Клиентских компонентов | 16 |
| Тестов | 79 |
| Раундов ревью всего | 11 |
| Исправлений по ревью | 66 |

## Beads — открытые задачи

| ID | Приоритет | Задача |
|----|-----------|--------|
| surprise-arena-0mb | P1 | Платформенные сборки: Yandex Games + VK |
| surprise-arena-o7t | P1 | Интеграция анимаций от аниматора (6 шт.) |
| surprise-arena-c4g | P1 | platformAdSignature: fail-closed в production |
| surprise-arena-yh0 | P1 | Defender lock: параллельные дуэли |
| surprise-arena-nc7 | P2 | E2E setup: идемпотентная миграция |
| surprise-arena-1eg | P2 | Timezone: rewarded daily limit UTC vs CURRENT_DATE |

## Beads — закрытые задачи (Sprint 2)

| ID | Задача | Закрыт |
|----|--------|--------|
| surprise-arena-02n | TicketWalletService конфиг | PR #4 |
| surprise-arena-uwm | CI/CD pipeline | PR #4 |
| surprise-arena-i8t | Перевод комментариев | PR #4 |
| surprise-arena-hhm | RuntimeConfig sync | PR #4 |
| surprise-arena-744 | Yandex/VK верификация | PR #4 |
| surprise-arena-wd9 | E2E тесты | PR #4 |

## Ключевые даты

- 03.04.2026 — аниматор сдаёт ассеты
- 05.04.2026 — build lock
- 12.04.2026 — релиз на Яндекс Игры + VK
