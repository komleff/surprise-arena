# Архитектурный аудит реализации

Дата: 2026-03-28

Область проверки:

- соответствие реализации документам GDD
- соответствие ТЗ экранов
- соответствие архитектурному документу

Формат проверки:

- audit only, без исправлений кода
- проверка client, server, shared, config

## Общий вердикт

Текущая реализация не соответствует docs/gdd/GDD-SurpriseArena-v1_0.md, docs/specs/TZ-Screens-SurpriseArena-v1_0.md и docs/architecture/Architecture-SurpriseArena-v1_0.md.

Формульное ядро и часть серверных инвариантов реализованы аккуратно, но есть системные расхождения в оркестрации real-time боя, монетизации, bootstrap-потоке, revenge-flow и экранных сценариях.

## Ключевые несоответствия

### P0. Монетизация не server-authority

Клиент сам генерирует platformTxId и отправляет его на сервер без подтверждения со стороны платформенного SDK:

- client/src/ui/components/ShopScreen.tsx:270-291

Серверные маршруты принимают только skuId и platformTxId:

- server/src/meta/routes/surprise.ts:803-821
- server/src/meta/routes/surprise.ts:878-899

Сервис магазина проверяет только уникальность platform_tx_id, но не валидирует факт оплаты:

- server/src/meta/services/ShopService.ts:47-88
- server/src/meta/services/ShopService.ts:300-336

Риск: начисление осколков и VIP можно инициировать поддельным клиентским запросом.

### P0. Архитектура real-time боя не закрыта целиком

Клиент создаёт Colyseus-комнату через client.create:

- client/src/services/DuelClient.ts:77

Координатор боя лишь сохраняет roomOptions в кэш и возвращает пустой roomId:

- server/src/meta/services/DuelCoordinator.ts:131-176

Комната при onCreate сразу удаляет duelOptions из кэша и ждёт join по токену:

- server/src/rooms/DuelRoom.ts:101-107
- server/src/rooms/DuelRoom.ts:137-138

В репозитории не найден завершённый поток подключения второго участника к уже созданной комнате. Для live-defender это критический архитектурный риск.

### P1. Bootstrap собран в обход готового агрегатора

Маршрут bootstrap возвращает hourlyPrize с expectedPrize = null и nextAt как Date.now() + 1h:

- server/src/meta/routes/surprise.ts:91-94

При этом HomeAggregateService уже умеет корректно собирать эти данные:

- server/src/meta/services/HomeAggregateService.ts:21-79

Риск: главный экран получает неполный и частично фиктивный агрегат, несмотря на наличие правильной серверной реализации.

### P1. Hunt flow расходится с GDD и ТЗ экранов

Главный экран запускает охоту сразу и переводит игрока прямо на экран боя:

- client/src/ui/components/MainScreen.tsx:362-367

Экран hunt-search зарегистрирован, но не встроен в реальный пользовательский поток:

- client/src/main.tsx:112-113

Матчмейкер делает мгновенные проходы narrow, wide, DB и bot без описанных в документации ступеней ожидания:

- server/src/meta/services/HuntMatchmaker.ts:84-153

Риск: UX охоты и серверная логика подбора не соответствуют документированному сценарию поиска.

### P1. Revenge-flow выглядит незавершённым

Маршрут revenge/start опирается на battleLogService.canRevenge:

- server/src/meta/routes/surprise.ts:436-457

В схеме БД can_revenge по умолчанию false:

- server/src/db/migrations/001_initial_schema.sql:120

Основной settlement пишет battle log напрямую и не выставляет can_revenge:

- server/src/meta/services/DuelSettlementService.ts:287-321

Риск: revenge eligibility может не появляться для обычных завершённых боёв.

### P1. Щит нового лидера выдается слишком широко

После settlement сервер проверяет только факт смены top-1 и сразу ставит shield:

- server/src/meta/services/DuelSettlementService.ts:165-171

Проверки, что новый лидер лично получил лидерство именно в этом бою, в коде нет.

Риск: механика щита расходится с GDD.

### P2. Свой и чужой профиль закрыты не полностью

Сервер умеет отдавать публичный профиль с данными по коллекции:

- server/src/meta/routes/surprise.ts:584-621

Но клиент для собственного профиля принудительно держит figurineCount и uniqueFigurineCount равными нулю:

- client/src/ui/components/ProfileScreen.tsx:323-336

Переход в коллекцию из профиля не различает владельца:

- client/src/ui/components/ProfileScreen.tsx:292-294

Экран коллекции всегда запрашивает только коллекцию текущего игрока:

- client/src/ui/components/CollectionScreen.tsx:194-201

Серверный endpoint коллекции тоже работает только от auth profile:

- server/src/meta/routes/surprise.ts:1015-1024

Риск: требование просмотра чужой коллекции не реализовано.

### P2. Обязательные модальные сценарии не подключены

В ScreenManager есть API регистрации модалок:

- client/src/ui/screens/ScreenManager.tsx:50

Реальных регистраций модалок в клиентском коде не найдено.

Риск: обязательные экранные состояния из ТЗ, включая shield/remove-потоки, не проведены до готового UX.

### P2. Hourly prize тикает от старта процесса, а не от часа

Сервис запускает setInterval от момента старта сервера:

- server/src/meta/services/HourlyPrizeService.ts:24-34

Риск: фактический момент выдачи призов не совпадает с пользовательским ожиданием «каждый час по часу».

### P3. Rewarded mass restore расходится с игровой моделью

Награда mass_restore добавляет фиксированное значение runtimeConfig.leagues.minWeight:

- server/src/meta/services/RewardedAdService.ts:106-114

Риск: механика восстановления массы расходится с описанием в GDD, где ожидается восстановление части потери, а не фиксированного объёма.

## Матрица трассировки

| Область | Требование | Реализация | Статус |
|---|---|---|---|
| Shared формулы | Боевая математика должна быть общей и детерминированной | shared/src/surprise/formula.ts и shared/src/surprise/formula.test.ts | OK |
| Bootstrap | Главный экран должен получать полный агрегат home data | server/src/meta/routes/surprise.ts:91-94 обходит server/src/meta/services/HomeAggregateService.ts:21-79 | ISSUE |
| Hourly prize | Нужны корректные nextAt и expectedPrize | bootstrap отдаёт expectedPrize = null | ISSUE |
| Hunt flow | Поиск цели должен следовать сценариям GDD и ТЗ | client/src/ui/components/MainScreen.tsx:362-367 и server/src/meta/services/HuntMatchmaker.ts:84-153 | ISSUE |
| Экран hunt-search | Должен быть частью фактической навигации | client/src/main.tsx:112-113, без найденного использования | ISSUE |
| Real-time duel | Подключение участников к комнате должно быть завершённым и устойчивым | client/src/services/DuelClient.ts:77, server/src/meta/services/DuelCoordinator.ts:131-176, server/src/rooms/DuelRoom.ts:101-107 | ISSUE |
| Платформенные покупки | Сервер обязан валидировать факт покупки | client/src/ui/components/ShopScreen.tsx:270-291 и server/src/meta/services/ShopService.ts:47-88 | ISSUE |
| Revenge | Журнал должен позволять валидный revenge flow | server/src/meta/routes/surprise.ts:436-457 и server/src/meta/services/DuelSettlementService.ts:287-321 | ISSUE |
| Leader shield | Щит только новому лидеру, получившему лидерство в бою | server/src/meta/services/DuelSettlementService.ts:165-171 | ISSUE |
| Публичный профиль | Чужой профиль должен показывать актуальные stats | server/src/meta/routes/surprise.ts:584-621 | OK |
| Свой профиль | Собственный профиль должен показывать прогресс коллекции | client/src/ui/components/ProfileScreen.tsx:323-336 | ISSUE |
| Коллекция чужого игрока | Должен быть просмотр чужой коллекции | client/src/ui/components/CollectionScreen.tsx:194-201 и server/src/meta/routes/surprise.ts:1015-1024 | ISSUE |
| Modal UX | Обязательные модалки должны быть зарегистрированы | client/src/ui/screens/ScreenManager.tsx:50, без найденных регистраций | ISSUE |
| SQL safety | Серверные запросы должны быть параметризованы | по просмотренным сервисам используется параметризация | OK |

## Что выглядит корректно

- shared/src/surprise/formula.ts соответствует роли общего формульного ядра
- shared/src/surprise/contracts.ts сохраняет обратную совместимость для hasCooldown?: boolean
- client/src/ui/components/LeaderboardScreen.tsx содержит cleanup scroll listener
- серверные SQL-запросы в просмотренных сервисах параметризованы
- клиент использует signal-based state management

## Итог для оператора

Релизный риск сейчас определяется не отдельными UI-правками, а системными расхождениями в server-authority и orchestration-слое. Критичны три зоны: platform purchases, real-time duel lifecycle и несогласованный bootstrap/home flow.
