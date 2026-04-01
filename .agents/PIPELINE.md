# Пайплайн разработки Surprise Arena

**Версия:** 2.0
**Обновлён:** 2026-04-01

---

## 1. Философия

### Zero Trust to Human Tech Skills

1. **Человек не проверяет код.** Оператор принимает решения на основе вердиктов.
2. **Бинарный контроль.** Каждый этап: `APPROVED` или `CHANGES_REQUESTED`.
3. **Автономность качества.** Тесты + многоуровневое ревью + разделение ролей.

Соло-разработчик управляет ИИ-агентами как менеджер, а не как программист.

---

## 2. Карта компонентов

| Компонент | Тип | Расположение | Назначение |
|-----------|-----|-------------|-----------|
| PM | Роль | `.agents/PM_ROLE.md` (детали), `AGENT_ROLES.md` (сводка) | Оркестрация спринтов |
| Architect | Роль | `.agents/AGENT_ROLES.md` | Архитектурные решения |
| Developer | Роль + агент | `.claude/agents/developer.md` | Реализация, TDD |
| Reviewer | Роль + агент | `.claude/agents/reviewer.md` | Проверка PR по 3 аспектам |
| Tester | Агент | `.claude/agents/tester.md` | Тесты и покрытие |
| Planner | Агент | `.claude/agents/planner.md` | Исследование, планы |
| sprint-pr-cycle | Скилл | `.claude/skills/sprint-pr-cycle/` | Цикл PR: ревью → фикс → отчёт |
| Rules | Правила | `.claude/rules/*.md` | Ограничения по типу кода |
| Hooks | Хуки | `.claude/settings.json` | Тесты перед коммитом, PR-gate |
| Memory Bank | Контекст | `.memory_bank/` | Состояние между сессиями |
| Beads | Задачи | `.beads/` | Issue tracking для ИИ |
| Review prompts | Промпты | `.review-sprint-*/` | Шаблоны для внешних ревьюеров |

---

## 3. Роли и агенты

Подробное описание ролей, промпты активации, Review Tiers, формат вердикта — см. **`.agents/AGENT_ROLES.md`**.

Детальные инструкции для каждого агента — см. **`.claude/agents/*.md`**.

### Контекстный бюджет (lazy loading)

| Роль | Файлы Memory Bank при старте |
|------|------------------------------|
| Developer, Tester | `status.md` |
| Planner | `status.md` + `techContext.md` + `systemPatterns.md` |
| Reviewer | `status.md` + `systemPatterns.md` |

---

## 4. Правила и хуки

### Модульные правила (`.claude/rules/`)

Загружаются автоматически по паттерну пути файла:

| Файл | Паттерн | Суть |
|------|---------|------|
| `universal.md` | `**/*` | Язык, git, качество — для всех файлов |
| `server.md` | `server/**` | Транзакции, server-authority, idempotency |
| `client.md` | `client/**` | Preact, signals, hints-only из shared |
| `shared.md` | `shared/**` | Чистые функции, zero deps, no side-effects |
| `tests.md` | `**/*.test.*` | TDD, AAA-паттерн, что (не) мокать |

### Хуки (`.claude/settings.json`)

| Хук | Триггер | Что делает |
|-----|---------|-----------|
| PreToolUse | `git commit*` | Запускает тесты (`npm run test --if-present`) |
| PreToolUse | `gh pr comment*` | Проверяет, что PR существует (PR-gate) |
| PostToolUse | `Write\|Edit` | Напоминание: проверь тесты перед коммитом |

---

## 5. Memory Bank

| Файл | Назначение | Когда обновлять |
|------|-----------|----------------|
| `status.md` | Ветка, фаза, спринт, история, метрики | После каждого спринта |
| `systemPatterns.md` | Архитектурные паттерны | При изменении архитектуры |
| `techContext.md` | Стек технологий | При смене технологий |
| `productContext.md` | Игровые механики, бизнес-контекст | При изменении механик |

Claude Code не помнит предыдущие сессии. Memory Bank восстанавливает контекст.

---

## 6. Beads — issue tracking

AI-native задачи в репозитории (`.beads/`). Основные команды:

```bash
bd ready                    # Доступные задачи (без блокеров)
bd create --title="..." --type=task --priority=2
bd close <id1> <id2> ...    # Закрыть задачи
bd dep add <A> <B>          # A зависит от B
bd blocked                  # Заблокированные
bd remember "insight"       # Запомнить инсайт
bd dolt push                # Синхронизировать
```

---

## 7. Промпты для внешних ревьюеров

Для Sprint Final оператор передаёт PR внешним моделям с промптами из `.review-sprint-*/`:

- `prompt-gpt54-architecture.md` — архитектура + безопасность + паттерны
- `prompt-codex-compliance.md` — матрица соответствия, валидация каждого фикса

PM готовит промпты с контекстом: какие файлы затронуты, какие issues закрыты, на что обратить внимание. Формат стандартизирован в скилле `sprint-pr-cycle`.

---

## 8. Рабочий цикл спринта

```
1. PM: спланируй Sprint N
   ├── Читает status.md, декомпозирует задачи
   └── Создаёт issues в Beads

2. Developer-субагент: реализуй по плану
   ├── TDD: RED → GREEN → REFACTOR
   └── Push + PR

3. PM: запусти reviewer-субагентов (параллельно)
   ├── Архитектура / Безопасность / Качество
   └── Публикует консолидированный отчёт в PR

4. PM: делегируй фиксы Developer-субагенту
   └── Публикует отчёт об исправлениях в PR

5. Оператор: передай PR внешним ревьюерам
   ├── Copilot (inline) + ChatGPT (архитектура/compliance)
   └── /sprint-pr-cycle для обработки замечаний

6. PM: Landing the Plane
   ├── status.md, beads, финальный отчёт
   └── Оператор: merge
```

---

## 9. Обоснование выбора инструментов

| Инструмент | Проблема | Решение | Источник |
|-----------|---------|---------|----------|
| Нативные агенты | Потеря инструкций между сессиями | `.claude/agents/` с полными инструкциями | Creatman |
| Модульные правила | Контекстные ограничения размывают промпт | `.claude/rules/` по паттерну пути | Creatman |
| universal.md | Дублирование общих конвенций | Один файл `**/*` — загружается всегда | Собственная практика |
| sprint-pr-cycle | Ручная обработка замечаний | Автоматизация: парсинг → фиксы → отчёт | SkillsMP |
| PreToolUse (tests) | Коммиты без тестов | `npm run test` перед commit | Creatman |
| PR-gate хук | Комментарий в несуществующий PR | Проверка `gh pr view` перед `gh pr comment` | Собственная практика |
| Memory Bank | Потеря контекста между сессиями | 4 файла, lazy loading по ролям | Cline Memory Bank |
| Beads | GitHub Issues не для ИИ | CLI-first, зависимости, offline, memory | Beads |
| Review Tiers | Одинаковый ревью для README и auth | 4 уровня пропорционально риску | SuperFlow |
| Кросс-модельный ревью | Blind spots одной модели | GPT-5.4 + Codex + Copilot | SuperFlow |
| TDD | Код без тестов | RED → GREEN → REFACTOR | SuperPowers |
| Подпись роль+модель | Агенты неотличимы под одним аккаунтом | `— [Роль] ([Модель])` в каждом отчёте | Собственная практика |

---

## 10. Первоисточники

| Источник | URL | Что взято |
|----------|-----|-----------|
| **Creatman** | https://habr.com/ru/articles/1013330/ | Три слоя: правила, агенты, хуки |
| **SuperFlow** | https://github.com/egerev/superflow | Review Tiers, governance по риску |
| **SuperPowers** | https://github.com/obra/superpowers | TDD, systematic debugging |
| **Beads** | https://github.com/steveyegge/beads | AI-native issue tracking |
| **Cline Memory Bank** | — | Структурированный контекст между сессиями |
| **Thariq (Anthropic)** | https://habr.com/ru/articles/1011524/ | Типология скиллов |
| **SkillsMP** | https://skillsmp.com/ | Формат SKILL.md |

---

## Быстрый старт

См. **`.agents/HOW_TO_USE.md`** — пошаговое руководство для оператора с промптами и шпаргалкой.
