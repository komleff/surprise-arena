# План: Оптимизация пайплайна — устранение дублирования

## Контекст

Пайплайн собран из 5 источников (Creatman, SuperFlow, SuperPowers, Beads, Cline Memory Bank). Каждый привнёс свой слой конфигурации. За 5 спринтов накопилось дублирование: одни и те же правила прописаны в 3-4 местах, Memory Bank содержит 6 файлов из которых активно обновляются 2.

**Цель:** убрать дублирование, сократить контекстный бюджет при старте агента, не потерять ни одного уникального правила.

---

## Что меняем

### 1. CLAUDE.md → чистый индекс

Сейчас CLAUDE.md дублирует правила из `.claude/rules/` и `.agents/AGENT_ROLES.md` ("русские комментарии", "пуш в main запрещён", "build && test").

**Действие:** оставить только таблицу навигации + команды. Правила убрать — они живут в rules/.

**Файл:** `CLAUDE.md`

### 2. Общие правила → `.claude/rules/universal.md`

"Русские комментарии", "пуш в main запрещён", "build+test", "атомарность изменений" — повторяются в CLAUDE.md, AGENT_ROLES.md, tests.md.

**Действие:** создать `.claude/rules/universal.md` с glob `**/*` — загружается всегда. Убрать дубли из AGENT_ROLES.md и tests.md.

**Новый файл:** `.claude/rules/universal.md`
**Редактируемые:** `.agents/AGENT_ROLES.md`, `.claude/rules/tests.md`

### 3. Memory Bank: 6 файлов → 4

Слить `activeContext.md` + `progress.md` → `status.md` (текущее состояние + таймлайн).
Остальные 4 (systemPatterns, techContext, productContext, projectbrief) — оставить как есть, они уникальны и редко меняются.

**Действие:** создать `status.md`, удалить `activeContext.md` и `progress.md`.
**Файлы:** `.memory_bank/status.md` (новый), `.memory_bank/activeContext.md` (удалить), `.memory_bank/progress.md` (удалить)

### 4. Rules: кросс-ссылки вместо повторов

В `server.md` и `client.md` архитектурные паттерны (server-authority, reconnect-safety, lazy evaluation) продублированы из `systemPatterns.md`.

**Действие:** в server.md/client.md заменить объяснения паттернов на ссылки: "См. systemPatterns.md — Server-Authority". Оставить только тактические правила (запреты, конкретные ограничения).

**Файлы:** `.claude/rules/server.md`, `.claude/rules/client.md`

---

## Что НЕ меняем

- `.claude/rules/shared.md` — полностью уникален, 0 дублей
- `.memory_bank/systemPatterns.md` — master-документ паттернов, высокая ценность
- `.memory_bank/techContext.md` — инвентарь модулей, уникален
- `.memory_bank/productContext.md` — механики игры, уникален
- `.memory_bank/projectbrief.md` — executive summary, уникален
- `.agents/AGENT_ROLES.md` — уникальные роли и workflow (только убрать дубли правил)
- `.claude/skills/sprint-pr-cycle/` — только что создан, не трогаем

---

## Результат

| До | После |
|----|-------|
| 12 файлов конфигурации | 11 файлов (−1 за слияние memory bank) |
| "Русские комментарии" в 3 местах | В 1 месте (universal.md) |
| "Пуш в main запрещён" в 2 местах | В 1 месте (universal.md) |
| Паттерны server-authority в 3 местах | В 1 master + 2 ссылки |
| activeContext + progress перекрываются | 1 файл status.md |

---

## Верификация

1. `npm run build && npm run test` — код не затронут, только документация
2. Проверить что glob `**/*` в universal.md корректно матчит все файлы
3. Проверить что ни одно уникальное правило не потеряно (чеклист ниже)

### Чеклист уникальных правил (не должны пропасть)

- [ ] TDD RED-GREEN-REFACTOR (tests.md)
- [ ] Pure functions в shared/ (shared.md)
- [ ] operationId идемпотентность (server.md)
- [ ] Reconnect-safety через REST (server.md)
- [ ] Bundle size ≤ 185kB (client.md)
- [ ] Нет DOM-манипуляций (client.md)
- [ ] PR-gate (AGENT_ROLES.md)
- [ ] Review Tiers (AGENT_ROLES.md)
- [ ] Обработка замечаний CRITICAL (AGENT_ROLES.md)
- [ ] Мок-правила: что мокать, что нет (tests.md)

---

## Оптимизация контекстного бюджета

### Текущий расход: ~18K токенов если загрузить всё

| Источник | ~Токенов | Проблема |
|----------|----------|----------|
| Memory Bank (6 файлов) | 5000 | Грузятся все 6, нужны 1-2 |
| AGENT_ROLES.md | 2400 | Каждый агент читает весь файл |
| Rules (4 файла) | 2200 | Загружаются по glob — ок |
| CLAUDE.md | 550 | Ок |

### Действия

**Memory Bank — ленивая загрузка.** В каждом агенте (`.claude/agents/*.md`) указать конкретные файлы:
- developer.md: `status.md` (единственный)
- planner.md: `status.md` + `techContext.md` + `systemPatterns.md`
- reviewer.md: `status.md` + `systemPatterns.md`
- tester.md: `status.md`

Экономия: ~3000 токенов на вызов developer/tester (не грузят productContext, projectbrief, systemPatterns).

**AGENT_ROLES.md — оставить единым файлом.** Разбивать на 4 файла создаст проблему: PM должен знать роли субагентов для делегирования. Вместо этого — в промптах агентов указать "читай только секцию N".

---

### 5. Обновить docs/PIPELINE.md

Отразить все изменения в пайплайне:
- universal.md как новый слой правил
- Слияние Memory Bank файлов (status.md вместо activeContext + progress)
- Скилл `/sprint-pr-cycle` как часть рабочего цикла
- PR-gate правило и хук
- Защита от компромиссов PM (CRITICAL-замечания)

**Файл:** `docs/PIPELINE.md`

### 6. Создать docs/HOW_TO_USE.md

Практическое руководство для оператора:
- Как запустить спринт (промпт PM)
- Как использовать `/sprint-pr-cycle`
- Как передать PR внешним ревьюерам
- Как контролировать PM (чеклист)
- Шпаргалка beads команд
- Шпаргалка промптов для каждой роли

**Новый файл:** `docs/HOW_TO_USE.md`

### 7. Обновить Первоисточники в PIPELINE.md (секция 13)

Добавить новые источники, использованные в этой сессии:

- **Thariq Shihipar (Anthropic) — 9 типов скиллов для Claude Code**
  - Статья: https://habr.com/ru/articles/1011524/
  - Что взято: Типология скиллов (ранбук, CI/CD, верификация), практики создания (config.json, progressive disclosure, hooks)
  - Ключевая идея: Скиллы как стандартизированные единицы автоматизации

- **SkillsMP / Community Skills**
  - Маркетплейс: https://skillsmp.com/
  - Официальные: https://github.com/anthropics/skills, https://github.com/anthropics/claude-plugins-official
  - Что взято: Формат SKILL.md, структура `.claude/skills/`, invocation patterns

**Файл:** `docs/PIPELINE.md` (секция 13)
