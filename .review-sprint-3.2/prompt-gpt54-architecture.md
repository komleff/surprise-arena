# Sprint Final Review — GPT-5.4 (Архитектура, Безопасность, Паттерны)

## Роль

Ты — внешний ревьювер. Проверяешь Sprint 3.2 проекта Surprise Arena.
Уровень ревью: **Sprint Final**.

## Контекст проекта

- **Surprise Arena** — PvP-игра с боями яиц, рейтингами, коллекцией фигурок
- Стек: Preact + TypeScript (клиент), Node.js + Colyseus + PostgreSQL (сервер), shared пакет
- Monorepo: `client/`, `server/`, `shared/`, `config/`
- Комментарии в коде — на русском, идентификаторы — на английском

## Что проверять

### Фокус 1: Архитектура
- Соответствие server-authority паттерну (клиент — дисплей, сервер — источник истины)
- Правильность разделения по слоям: routes → services → DB
- Shared contracts — обратная совместимость при расширении интерфейсов
- Нет ли циклических зависимостей или нарушения слоёв

### Фокус 2: Безопасность
- SQL injection (все запросы параметризованы?)
- XSS (пользовательский ввод экранируется?)
- Авторизация (все endpoints защищены authMiddleware?)
- Утечка данных (внутренние ошибки не раскрываются клиенту?)
- OWASP Top 10

### Фокус 3: Паттерны
- Консистентность с существующими паттернами кодовой базы
- Не добавляются ли новые паттерны когда можно использовать существующие
- Правильное использование signals (Preact), services (server)

## PR-ы спринта (6 штук)

### PR #8 — fix(g9b): align shop SKUs with balance.json
**Проблема:** POST /shop/buy-item возвращал 500 из-за SKU mismatch между клиентом и сервером
**Изменения:** 2 файла, +19 −8
- `ShopScreen.tsx` — SKU и цены выровнены по balance.json
- `surprise.ts` — бизнес-ошибки возвращают 400 вместо 500

### PR #9 — fix(n0d): populate myPosition from leaderboard in bootstrap
**Проблема:** myPosition: null захардкожен в bootstrap, на экране "#—"
**Изменения:** 1 файл, +3 −1
- `surprise.ts` — вызов leaderboardService.getPosition(profileId)

### PR #10 — fix(kfj): write opponent_name in battle log
**Проблема:** opponent_name не записывался в surprise_battle_log
**Изменения:** 5 файлов, +16 −2
- `DuelResolver.ts` — расширен DuelInput (attackerDisplayName, defenderDisplayName)
- `DuelSettlementService.ts` — opponentName параметр в writeBattleLog, INSERT пишет opponent_name
- `DuelRoom.ts` — прокидывает displayName из opts в DuelInput
- Тесты обновлены

### PR #11 — feat(ynh): add shelter button to main screen
**Проблема:** Кнопка "Укрытие" отсутствовала на MainScreen
**Изменения:** 1 файл, +18
- `MainScreen.tsx` — кнопка "Укрытие" → pushScreen('hide')

### PR #12 — feat(073): collection endpoint + figurine display
**Проблема:** Коллекция не отображалась, фигурка при разбивании — только rarity текстом
**Изменения:** 4 файла, +159 −35
- `surprise.ts` — GET /collection endpoint
- `metaClient.ts` — getCollection() метод
- `CollectionScreen.tsx` — загрузка реальных данных, сетка 24 фигурки, маппинг имён/emoji
- `BattleResultScreen.tsx` — карточка фигурки с именем/emoji/цветом

### PR #13 — feat(xu6): leaderboard raid availability flags
**Проблема:** Кнопка Рейд показывалась для всех, включая недоступных целей
**Изменения:** 4 файла, +38 −7
- `contracts.ts` — isHidden?, isShielded?, isSelf? в LeaderboardEntry
- `LeaderboardService.ts` — SQL выбирает hide_until/shield_until, mapEntry вычисляет флаги
- `surprise.ts` — передаёт profileId в getLeaderboard
- `LeaderboardScreen.tsx` — бейджи "В укрытии"/"Под щитом" вместо кнопки

## Инструкция

1. Прочитай каждый PR (команда: `git diff master...<branch>`)
2. Для контекста прочитай файлы целиком (не только diff)
3. Проверь по трём фокусам (архитектура, безопасность, паттерны)
4. Выведи вердикт в формате:

```
## Sprint Final Review — Архитектура и Безопасность

### Общий вердикт: [APPROVED / CHANGES_REQUESTED / ESCALATION]

### PR #8 (g9b): [OK / ISSUE]
[описание]

### PR #9 (n0d): [OK / ISSUE]
[описание]

### PR #10 (kfj): [OK / ISSUE]
[описание]

### PR #11 (ynh): [OK / ISSUE]
[описание]

### PR #12 (073): [OK / ISSUE]
[описание]

### PR #13 (xu6): [OK / ISSUE]
[описание]

### Кросс-PR анализ
- Конфликты между PR?
- Общие риски?
- Рекомендации?

### Итог для оператора
[1-3 предложения — можно ли мержить спринт]
```

## Ветки для проверки

```bash
git fetch origin
git diff master...origin/sprint-3.2/g9b
git diff master...origin/sprint-3.2/n0d
git diff master...origin/sprint-3.2/kfj
git diff master...origin/sprint-3.2/ynh
git diff master...origin/sprint-3.2/073
git diff master...origin/sprint-3.2/xu6
```
