# План: Аудит Starter Kit и организация документации

**Дата:** 2026-03-27
**Статус:** На рассмотрении

---

## Контекст

Проект Surprise Arena инициализирован через Starter Kit (Bonk-Race). Нужно:
1. Проверить полноту настроек
2. Упорядочить документацию в `docs/`
3. Заполнить Memory Bank актуальными данными
4. Убедиться, что всё готово к старту разработки

---

## Состояние Starter Kit

### ✅ Готово
| Компонент | Файл | Статус |
|-----------|------|--------|
| Правила для Claude | `CLAUDE.md`, `CLAUDE-core.md` | Готово |
| Роли агентов | `.agents/AGENT_ROLES.md`, `.agents/PM_ROLE.md`, `.agents/HOW_TO_USE.md` | Готово |
| Memory Bank (шаблоны) | `.memory_bank/*.md` (6 файлов) | Шаблоны есть, **данные пустые** |
| Настройки Claude | `.claude/settings.json` | Готово |
| Защита main | settings.json deny-list | Готово |
| Документация проекта | `docs/` (5 файлов) | Готово |

### ❌ Не готово / требует действий
| Компонент | Проблема | Приоритет |
|-----------|----------|-----------|
| Memory Bank данные | Все файлы — пустые шаблоны с плейсхолдерами | **Высокий** |
| Структура monorepo | Нет `server/`, `client/`, `shared/`, `config/` | Средний (PM создаёт) |
| Beads | Упомянут в HOW_TO_USE.md, но не настроен | Низкий (опционально) |
| CI/CD | `.github/workflows/` пуст | Средний |

---

## Предлагаемая структура `docs/`

**Текущее состояние** — все 5 файлов лежат в корне `docs/`:
```
docs/
├── Architecture-SurpriseArena-v1_0.md
├── GDD-SurpriseArena-v1_0.md
├── TechNotes-SurpriseArena-v1_0.md
├── TZ-Animation-SurpriseArena-v1_0.md
├── TZ-Screens-SurpriseArena-v1_0.md
├── notebooks/   (пусто)
└── plans/       (планы Claude)
```

**Предлагаемая структура:**
```
docs/
├── gdd/                             # Игровой дизайн (Game Design Document)
│   └── GDD-SurpriseArena-v1_0.md
├── architecture/                    # Техническая архитектура
│   ├── Architecture-SurpriseArena-v1_0.md
│   └── TechNotes-SurpriseArena-v1_0.md
├── specs/                           # Технические задания
│   ├── TZ-Screens-SurpriseArena-v1_0.md
│   └── TZ-Animation-SurpriseArena-v1_0.md
├── notebooks/                       (пусто — оставить)
└── plans/                           (планы Claude — не трогать)
```

**Обоснование:**
- `gdd/` — источник правды для игровых механик, читается PM и всей командой
- `architecture/` — TechNotes тесно связан с Architecture (v1.0 явно вычищен из Architecture)
- `specs/` — TZ для исполнителей (фронтенд + аниматор)

---

## Что нужно заполнить в Memory Bank

После переноса файлов — заполнить шаблоны:

| Файл | Что внести |
|------|-----------|
| `projectbrief.md` | Название, дата релиза 12.04.2026, платформы YG+VK, стек |
| `techContext.md` | Preact+TS (client), Express+PostgreSQL (server), Colyseus (battle) |
| `productContext.md` | Два лиги, три действия, экономика яиц |
| `systemPatterns.md` | Server-authority, shared-first, reconnect-safety |
| `activeContext.md` | Текущий статус: документация готова, код ещё не начат |
| `progress.md` | Выполнено: инициализация. В процессе: — |

---

## Шаги выполнения

1. **Создать подпапки** `docs/design/`, `docs/architecture/`, `docs/specs/`
2. **Переместить файлы** по новой структуре
3. **Заполнить Memory Bank** на основе документов (особенно Architecture и GDD)
4. **Проверить** `.memory_bank/activeContext.md` — зафиксировать текущий статус

---

## Проверка

После выполнения:
- `docs/` содержит 3 подпапки с правильно распределёнными файлами
- `.memory_bank/` заполнен реальными данными (без плейсхолдеров)
- `git status` показывает только перемещения и изменения в memory bank
- CLAUDE.md ссылки актуальны (сейчас указывают на `.memory_bank/activeContext.md` — правильно)

---

## Готовность к разработке

**Вывод:** Старт разработки возможен, но рекомендуется сначала:
1. Упорядочить `docs/` (5 минут)
2. Заполнить Memory Bank (PM-агент или оператор вручную)

После этого PM может декомпозировать требования и создать первый спринт.

**Дата релиза:** 12.04.2026 | **Build lock:** 05.04.2026 — 9 дней до lock.
