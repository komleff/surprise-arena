---
description: Правила для серверного кода (Express, PostgreSQL, Colyseus)
paths:
  - "server/**"
---

# Правила для серверного кода

> Архитектурные паттерны (Server-Authority, Reconnect-Safety, Lazy Evaluation, Idempotency) — см. `.memory_bank/systemPatterns.md`

## Тактические правила

- Express + PostgreSQL: все операции с данными через транзакции
- Colyseus — только транспорт для `DuelRoom`, без тиковой симуляции
- Все операции с ценностью (масса, билеты, осколки) — идемпотентны через `operationId`
- Весь пользовательский ввод валидируется на сервере
- Проверяй минимальную массу из `config/balance.json` при любом списании
- `hide_until`, `last_regen_at` — lazy evaluation при запросе (исключение: `HourlyPrizeService` — `setInterval`)

## Запрещено

- Хранить авторитетные данные на клиенте
- Импортировать из `client/`
- Менять публичные API без обновления архитектурного документа
- Использовать `any` в TypeScript
