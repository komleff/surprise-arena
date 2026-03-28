# Compliance Audit — Release v1.0 (chatgpt-5.3-Codex)

Дата аудита: 2026-03-28  
Скоуп: только релиз v1.0 (пострелизные требования отмечены как `N/A`)  
Источники требований:
- `docs/gdd/GDD-SurpriseArena-v1_0.md`
- `docs/specs/TZ-Screens-SurpriseArena-v1_0.md`
- `docs/architecture/Architecture-SurpriseArena-v1_0.md`
- `docs/architecture/TechNotes-SurpriseArena-v1_0.md`

Бейзлайн: текущий рабочий каталог на момент аудита (по согласованию с оператором параллельные нецелевые изменения проигнорированы).

## 1) Техническая валидация (build+test)

| Check ID | Команда | Результат | Доказательство |
|---|---|---|---|
| VAL-01 | `npm run build` | `PASS` | Все workspace-сборки прошли (`shared`, `server`, `client`) |
| VAL-02 | `npm run test` | `PASS` | `server`: 36 passed / 8 skipped, `shared`: 37 passed, `client`: no tests (passWithNoTests) |

Примечание: e2e в `server/src/__tests__` помечены как skipped, поэтому исполнимость подтверждена unit/integration уровнем.

## 2) Матрица соответствия (release-only)

Статусы: `PASS` / `PARTIAL` / `FAIL` / `N/A`  
Риск: `Blocker` / `Major` / `Minor`

| Requirement ID | Источник | Ожидаемое поведение | Фактическая реализация | Статус | Риск | Комментарий |
|---|---|---|---|---|---|---|
| A-01 | Architecture 2.1, 2.2 | Слои `routes -> services -> db`, server-authority | Маршруты `surprise.ts` используют сервисы, сервисы параметризуют SQL | PASS | Minor | Базовая слоистость соблюдена |
| A-02 | Architecture 5.1 | Все `/api/v1/surprise/*` под JWT auth | `router.use(authMiddleware)` в `server/src/meta/routes/surprise.ts:51` | PASS | Minor | Требование соблюдено |
| A-03 | Architecture 5.1 | REST shape: `hunt/raid/revenge` с `roomId`; `hide/start`, `hide/extend`, `hide/stop` | Реализованы `hide/buy`, `hide/stop`; `roomId` не возвращается (`joinToken` есть) | PARTIAL | Major | API частично расходится с архитектурным контрактом (`Architecture:492-502`) |
| A-04 | Architecture 5.2 | WS-события `duel.ready/snapshot/defenderIncoming/phaseChanged/closed` | Используются `phase_change/target_info/...`, `ready/closed/defenderIncoming` нет | FAIL | Major | Контракт WS в shared не соответствует архитектурной таблице (`duel.ts:14-36`) |
| A-05 | Architecture 6.1-6.2 | Жизненный цикл DuelRoom с фазами и таймерами 15/20 сек | Фазы и таймеры реализованы в `DuelRoom.ts` | PARTIAL | Major | Фазовая схема есть, но ветка `flee` отклоняется от ожидаемого потока |
| A-06 | Architecture 6.2, GDD 6.4 | При явном выборе нападающего (`attack`/`flee`) попытка подключить защищающегося | При `flee` сервер сразу ставит `defend` и уходит в `resolving` (`DuelRoom.ts:339-349`) | FAIL | Major | Потеря сценария `flee vs attack` при живом защитнике |
| A-07 | Architecture 3.6, GDD 12 | Бот в бою действует всегда `defend` | Реализовано `67% defend / 33% attack` (`DuelRoom.ts:382-384`) | FAIL | Major | Прямое расхождение с документом |
| A-08 | Architecture 6A | Атомарность/идемпотентность ключевых операций | Транзакции и `ON CONFLICT` присутствуют (`DuelSettlementService`, `ShopService`, `ShardWalletService`) | PASS | Minor | Основные инварианты выдержаны |
| A-09 | Architecture 2.2 (HomeAggregateService) | Bootstrap как единый агрегат главного экрана | `HomeAggregateService` реализован, но `/bootstrap` собирается вручную (`surprise.ts:57-113`) | PARTIAL | Major | Дублирование и расхождение агрегата |
| A-10 | Architecture 4.1 | Схема БД по основным таблицам релиза | `001_initial_schema.sql` покрывает core-таблицы (profiles, wallets, duels, logs, collection, shop, prizes, cooldowns) | PASS | Minor | Структурное покрытие релиза есть |
| A-11 | Architecture 5.4 | `PlatformAdapter` должен покрывать auth/purchase/rewarded/save/notify* | Клиент разделил интерфейсы на `IAuthAdapter` + `IAdsProvider`; методов notify*/saveProgress нет | PARTIAL | Major | Архитектурный интерфейс реализован неполно |
| A-12 | Architecture 2.2 | Наличие `AnalyticsService` и событий аналитики | В коде не найдено реализации `AnalyticsService`/`analytics.ts` (только упоминание в архитектуре) | FAIL | Minor | Нефункциональный gap по аналитике |
| G-01 | GDD 4.2, 16 | Двухпороговая модель лиг (500/300) | `ConfigLoader` + пересчёт лиги в `EggProfileService`/`DuelSettlementService` | PASS | Minor | Кор-механика соблюдена |
| G-02 | GDD 7-8 | Формула боя, break, comeback | `shared/formula.ts`, `DuelResolver.ts`, `DuelSettlementService.ts` | PASS | Minor | Математическое ядро в основном соответствует |
| G-03 | GDD 9.2 | Рейд: `minRaidWeight`, cooldown пары, стоимость по позиции | Проверки и тарифы реализованы (`RaidService`, `LeaderboardService`) | PASS | Minor | Соответствует |
| G-04 | GDD 13 | Revenge обходит cooldown пары | `/revenge/start` не проверяет pair cooldown, использует журнал | PASS | Minor | Соответствует |
| G-05 | GDD 9.7 | Неактивные исключаются из рейтинга | `LeaderboardService` фильтрует по `last_active_at` и `leaderboardInactivityHours` | PASS | Minor | Соответствует |
| G-06 | GDD 13, Glossary | `last_active_at` обновляется при входе, бое, покупке, укрытии | Обновляется на auth и settlement; для shop/hide нет явного `last_active_at` обновления | FAIL | Major | Частичное нарушение поведенческого инварианта активности |
| G-07 | GDD 9.6 | Ежечасный приз (top-3 premium, 4-500 shards) | Job и выдача реализованы в `HourlyPrizeService` | PASS | Minor | Серверная механика есть |
| G-08 | GDD 15.1, 11.5 | Рекламное видео релиза end-to-end | Сервер `POST /rewarded/claim` есть, но UI flow просмотра/кнопки в результате отсутствует | FAIL | Major | Релизный UX/flow не закрыт |
| S-01 | TZ 3.2, 5 | Главный экран: ресурсы, лига, состояния, ежечасный приз (таймер+ожидаемый приз) | Экран есть, но блок ежечасного приза не отображается как в ТЗ; `hourlyPrize.expectedPrize` в bootstrap = `null` | PARTIAL | Major | UX главного экрана неполный |
| S-02 | TZ 3.2, 4.1 | Нижняя навигация 5 кнопок, скрыта на боевых/loading | Реализована в `ScreenManager`, скрытие на battle/auth есть | PASS | Minor | Базово соответствует |
| S-03 | TZ 3.5a, 4.2 | Нажатие «Охота» -> экран «Поиск соперника» -> бой | `MainScreen` вызывает `startHunt()` и сразу `battle-attacker` (`MainScreen.tsx:365-367`) | FAIL | Major | Обязательный экран фактически не участвует в flow |
| S-04 | TZ 3.3, 4.2 | Окно подтверждения снятия щита | `shield-remove` modal type есть, но вызовов/реализации нет | FAIL | Major | Критичный UX-gap для shield |
| S-05 | TZ 3.8, 4.2, 5 | Входящая атака -> автоматический наложенный экран защиты | Нет перехода в `battle-defender` из входящих WS событий; событий defenderIncoming нет | FAIL | Major | Онлайн-оборона игрока не реализована |
| S-06 | TZ 3.6-3.7 | Экран нападающего, таймер 15с, `attack/flee`, затем ожидание | Экран реализован, но серверный branch `flee` принудительно auto-defend | PARTIAL | Major | UI есть, core-flow частично расходится |
| S-07 | TZ 3.9 | Экран результата: 10 исходов + переход к рекламе для 2/9 | 10 исходов отображаются, но кнопки/flow рекламного видео нет | FAIL | Major | Неполный релизный результат-UX |
| S-08 | TZ 3.2, 4.2 | «Скины»/«Боевой пропуск» неактивны, но нажатие => «Скоро!» | Кнопки просто disabled, всплывающее «Скоро!» не показывается (`ScreenManager.tsx:350`, `MainScreen.tsx:525`) | FAIL | Minor | Поведение не соответствует ТЗ |
| S-09 | TZ 3.5, 4.2 | Профиль чужого: «Коллекция» должна показывать чужие фигурки | `CollectionScreen` всегда грузит `/surprise/collection` текущего пользователя | FAIL | Major | Нет режима чужой коллекции |
| N-01 | GDD 15.2 | `OKAdapter` (пострелиз) | В релизе не требуется | N/A | Minor | Пострелиз |
| N-02 | GDD 15.2 | Активная механика Battle Pass/Skins | В релизе не требуется (но кнопки должны быть видимы) | N/A | Minor | Пострелиз (поведение кнопок проверено отдельно в S-08) |

## 3) Сводка покрытия

- Оценено требований (release-only): **27**
- `PASS`: **11**
- `PARTIAL`: **5**
- `FAIL`: **11**
- `N/A` (пострелиз): **2**

Метрики:
- Жёсткое соответствие (`PASS / (PASS+PARTIAL+FAIL)`): **40.7%**
- Функциональное покрытие (`(PASS+PARTIAL) / (PASS+PARTIAL+FAIL)`): **59.3%**

## 4) Критические расхождения (приоритет)

### Blocker
- Нет.

### Major
1. `flee`-ветка и live-defender flow расходятся с GDD/Architecture (`A-06`, `S-05`, `S-06`).
2. Поведение ботов не соответствует спецификации (`A-07`).
3. Поток охоты минует обязательный экран «Поиск соперника» (`S-03`).
4. Не реализовано окно снятия щита (`S-04`).
5. Рекламное видео не закрыто end-to-end в UI релиза (`G-08`, `S-07`).
6. `last_active_at` не обновляется для части требуемых действий (`G-06`).
7. Профиль чужого игрока не ведёт в чужую коллекцию (`S-09`).
8. Bootstrap/агрегат главного экрана частично фиктивен (`A-09`, `S-01`).

### Minor
1. Drift по контрактам REST/WS с архитектурным документом (`A-03`, `A-04`).
2. Не реализована ожидаемая реакция «Скоро!» для disabled-кнопок (`S-08`).
3. Не обнаружена запланированная аналитическая подсистема (`A-12`).

## 5) Рекомендации по устранению (без изменения кода в этом отчёте)

1. **Закрыть server-authority real-time цикл**: синхронизировать `DuelRoom` с архитектурным поведением для `flee` и входящей атаки, восстановить полноценный defender-flow.
2. **Привести ботов к спецификации**: фиксированное действие `defend`, убрать ветку случайной `attack`.
3. **Восстановить релизный UX-скелет TZ**: `hunt-search`, shield-confirm modal, «Скоро!» popups, flow rewarded-video.
4. **Унифицировать bootstrap**: перевести `/bootstrap` на `HomeAggregateService` (или эквивалентно довести current сборку до полного parity).
5. **Обновлять `last_active_at` по GDD**: login + battle + purchase + hide activation.
6. **Расширить collection API/клиент** для просмотра коллекции чужого профиля.
7. **Снять doc/code drift API**: либо обновить архитектурные контракты под факт, либо привести реализацию к контракту (`roomId`, hide start/extend, WS event naming).
8. **Добавить недостающий аналитический слой** (минимум: enum событий + сервис отправки + точки интеграции).

