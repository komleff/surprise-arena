---
description: Правила для клиентского кода (Preact, TypeScript, signals)
paths:
  - "client/**"
---

# Правила для клиентского кода

> Архитектурные паттерны (Client ≠ Source of Truth, PlatformAdapter) — см. `.memory_bank/systemPatterns.md`

## Тактические правила

- Preact + TypeScript + `@preact/signals`
- Навигация через `ScreenManager` (стек экранов)
- Формулы из `shared/` — только для подсказок (hints), не для расчётов
- Взаимодействие с платформой — только через `PlatformAdapter`
- Preact выбран за меньший бандл — не добавляй тяжёлые зависимости
- Анимационные ассеты — до 5 МБ суммарно

## Запрещено

- Прямые DOM-манипуляции (используй Preact)
- Импорт из `server/`
- Client-side расчёт массы или исхода боя
- Хардкод платформенно-специфичного кода вне адаптеров
