# План: Заполнение README.md на базе GDD и Архитектуры

## Контекст

Текущий README.md содержит только `# Surprise Arena` — пустой. Репозиторий имеет полный комплект документации (GDD v1.0.1, Architecture v1.0.1, TechNotes, Screen Specs). Нужно создать информативный README, который даёт быстрое понимание проекта для разработчика или ревьювера.

## Подход

Один файл для редактирования: `README.md` в корне репозитория.

### Структура README

1. **Заголовок + краткое описание** — 2-3 предложения из GDD §0 (Резюме)
2. **Основные механики** — краткий список из GDD §3 (принципы) и §4 (лиги)
3. **Стек технологий** — из Architecture §2.1 (слои системы)
4. **Структура монорепо** — дерево директорий с пояснениями
5. **Быстрый старт** — команды из package.json (dev, build, test)
6. **Конфигурация** — упоминание config/balance.json и RuntimeConfig
7. **Документация** — ссылки на docs/ (GDD, Architecture, TechNotes, Specs)
8. **Платформы** — таблица из GDD §1.1 и Architecture (стратегия релиза)

### Источники данных

| Секция README | Источник |
|---|---|
| Описание | `docs/gdd/GDD-SurpriseArena-v1_0.md` §0 |
| Механики | `docs/gdd/GDD-SurpriseArena-v1_0.md` §3-4 |
| Стек | `docs/architecture/Architecture-SurpriseArena-v1_0.md` §2.1 |
| Монорепо | Реальная структура + package.json |
| Команды | Root `package.json` scripts |
| Платформы | GDD §1.1 + Architecture стратегия релиза |

### Язык

README на **русском** (как и вся документация проекта). Идентификаторы и команды — на английском.

## Верификация

- Проверить что README рендерится корректно (markdown syntax)
- `npm run build` и `npm run test` — не затрагиваются
- Визуальная проверка структуры

## Файлы

- **Редактируется:** `README.md`
- **Читаются для контента:** `docs/gdd/GDD-SurpriseArena-v1_0.md`, `docs/architecture/Architecture-SurpriseArena-v1_0.md`, root `package.json`
