# Технический контекст

**Обновлён:** 2026-03-27

## Стек

### Frontend (client/)

| Компонент | Технология |
|-----------|------------|
| Фреймворк | Preact 10.28 |
| Язык | TypeScript 5.x |
| Состояние | @preact/signals 2.5 |
| Сборка | Vite 5.x |
| Сеть (WS) | colyseus.js 0.15 |
| Платформы | Яндекс Игры SDK, VK Bridge, Standalone |

### Backend (server/)

| Компонент | Технология |
|-----------|------------|
| Runtime | Node.js |
| Фреймворк | Express 4.18 |
| База данных | PostgreSQL (pg 8.11) |
| Battle transport | Colyseus 0.15 (WebSocket rooms) |
| Кэш | In-memory (не Redis) |
| Auth | JWT (jsonwebtoken 9.x) |

### Shared (shared/)

| Компонент | Назначение |
|-----------|------------|
| `shared/src/surprise/` | Боевая математика, перечисления, контракты, призы |

## Реализованные модули

### Server (22 модуля)

| Модуль | Назначение |
|--------|-----------|
| EggProfileService | Профиль: CRUD, лига, lazy eval |
| TicketWalletService | Билеты: lazy regen, atomic deduct |
| ShardWalletService | Осколки: idempotent transactions |
| PremiumService | Premium/VIP: stacking, lazy eval |
| DuelResolver | Исход боя: 10 типов, чистый |
| DuelRoom | Colyseus: фазовая машина, таймеры |
| DuelCoordinator | Оркестрация: lock, snapshot weights |
| DuelSettlementService | Atomic settlement: 10 шагов |
| BattleLogService | Журнал: 50 лимит, revenge CTA |
| HuntMatchmaker | In-memory: ±30%/±60%, боты |
| RaidService | Валидация, tiered cost, cooldown |
| HideService | Укрытие: блоки, cooldown |
| CollectionService | Фигурки: дубликаты |
| LeaderboardService | Ranking, inactive filter |
| HourlyPrizeService | setInterval job |
| HomeAggregateService | Bootstrap endpoint |
| ShopService | Покупки: atomic, idempotent |
| ComebackBuffService | FR-13 обёртка |
| authMiddleware | JWT Bearer verification |
| Routes: surprise | 14 маршрутов |
| Routes: auth | guest + platform + /me |
| index.ts (Colyseus) | MatchServer entry point |

### Client (16 компонентов)

| Компонент | Назначение |
|-----------|-----------|
| metaClient | REST API клиент |
| DuelClient | Colyseus WS + signals |
| PlatformManager | Детекция платформы |
| YandexAdapter | Яндекс Игры SDK |
| VKAdapter | VK Bridge |
| StandaloneAdapter | Dev/тест |
| ScreenManager | Навигация экранов |
| MainScreen | Главный экран |
| BattleAttackerScreen | Выбор атака/побег |
| BattleDefenderScreen | Выбор защита/контратака |
| BattleResultScreen | 10 вариантов исхода |
| BattleWaitScreen | Ожидание ответа |
| AuthScreen | Guest + platform login |
| LeaderboardScreen | Рейтинг + рейд |
| JournalScreen | Журнал + revenge |
| CollectionScreen | Фигурки |
| HideScreen | Укрытие |
| ProfileScreen | Профиль свой/чужой |
| ShopScreen | Магазин 2 таба |
| MatchSearchScreen | Поиск соперника |

## Команды

```bash
npm run dev          # MetaServer (Express) + client (Vite)
npm run build        # shared → server → client
npm run test         # vitest (58 тестов)
npm run db:migrate   # PostgreSQL миграции
```

## Ограничения

- Аниматор: дедлайн 03.04.2026 (до build lock 05.04)
- Battle resolution < 100 мс (server-side)
- Ресурсы анимации: суммарно ≤ 5 МБ
- Attacker timeout: 15 сек; Defender timeout: 20 сек (из config)
- Минимальная масса: 100 г
- Клиентский бандл: 185 kB (49 kB gzip)
