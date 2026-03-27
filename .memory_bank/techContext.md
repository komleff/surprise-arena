# Технический контекст

## Стек

### Frontend (client/)
| Компонент | Технология |
|-----------|------------|
| Фреймворк | Preact |
| Язык | TypeScript |
| Сборка | Vite (предполагается) |
| Платформы | Яндекс Игры SDK, VK Bridge, Standalone |

### Backend (server/)
| Компонент | Технология |
|-----------|------------|
| Runtime | Node.js |
| Фреймворк | Express |
| База данных | PostgreSQL |
| Battle transport | Colyseus (WebSocket rooms) |

### Shared (shared/)
| Компонент | Назначение |
|-----------|------------|
| `shared/src/surprise/` | Боевая математика и контракты (без дублирования между client/server) |

### Инфраструктура
| Компонент | Технология |
|-----------|------------|
| CI/CD | GitHub Actions (не настроен) |
| Контейнеры | Не определено |

## Архитектурные принципы

- **Server-authority:** клиент = дисплей + ввод, не источник правды
- **Shared-first:** вся боевая математика и контракты — в `shared/`, не дублировать
- **Reconnect-safety:** все мутации через REST, результат боя доступен без WS-реконнекта
- **No tick-simulation:** Colyseus room = только транспорт сообщений; разрешение боя — сервер, мгновенно

## Платформенные адаптеры

```
PlatformAdapter (интерфейс)
├── YandexAdapter   — Яндекс Игры SDK
├── VKAdapter       — VK Bridge + VK API push
├── OKAdapter       — OK (после релиза)
└── StandaloneAdapter — тестирование
```

## Команды

```bash
npm run dev        # [TBD] сервер разработки
npm run build      # [TBD] полная сборка
npm run test       # [TBD] тесты
```

## Ограничения

- Аниматор: дедлайн 03.04.2026 (до build lock 05.04)
- Battle resolution < 100 мс (server-side)
- Ресурсы анимации: суммарно ≤ 5 МБ
- Attacker timeout: 15 сек; Defender timeout: 20 сек (auto-protect)
- Клиент не генерирует анимации процедурно
- Минимальная масса: 100 г (защита от обнуления)
