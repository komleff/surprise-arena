---
description: Правила для клиентского кода (PixiJS, TypeScript, Spine)
paths:
  - "client/**"
---

# Правила для клиентского кода

> Архитектурные паттерны (Client ≠ Source of Truth, PlatformAdapter) — см. `.memory_bank/systemPatterns.md`

## Стек

- **PixiJS 8** + TypeScript + Vite
- **@pixi/spine-pixi** — Spine-анимации (яйцо и т.д.)
- **colyseus.js** — WebSocket-клиент для дуэлей
- Без фреймворков (Preact/React убран) — весь UI на PixiJS (Graphics, Text, Sprite, Container)

## Архитектура

- **Сцены**: наследуют `BaseScene` (Container). Жизненный цикл: `onEnter()` → `update(dt)` → `onExit()` → `dispose()`
- **SceneManager**: регистрирует фабрики сцен, кеширует экземпляры, переключает по `currentScreen` сигналу
- **Навигация**: `navigateTo(screen)` — сброс стека; `pushScreen(screen)` / `popScreen()` — стек
- **Реактивность**: собственный `Signal<T>` (`state/GameState.ts`) с `.subscribe()` — не `@preact/signals`
- **App**: инициализация PixiJS, letterbox 19.5:9, навбар, оверлеи с blur-эффектом
- **Дизайнерское разрешение**: 923×2000 (DESIGN_WIDTH × DESIGN_HEIGHT), масштабирование через letterbox

## Тактические правила

- UI-компоненты (`Button`, `Label`, `ProgressBar`, `Panel`, `Modal`, `NavBar`) — в `ui/`
- Формулы из `shared/` — только для подсказок (hints), не для расчётов
- Взаимодействие с платформой — только через `PlatformAdapter`
- Анимационные ассеты — до 5 МБ суммарно
- Загрузка ассетов через `Assets.load()` (PixiJS), не через fetch/XHR
- Spine: импортировать `@pixi/spine-pixi` в `main.ts` для регистрации загрузчиков

## Запрещено

- Прямые DOM-манипуляции (весь рендер через PixiJS)
- Импорт из `server/`
- Client-side расчёт массы или исхода боя
- Хардкод платформенно-специфичного кода вне адаптеров
- Добавление тяжёлых зависимостей (бандл должен быть компактным)
