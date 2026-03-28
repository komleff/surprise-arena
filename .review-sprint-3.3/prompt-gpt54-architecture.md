# Sprint Final Review — GPT-5.4 (Архитектура, Безопасность, Паттерны)

## Роль

Ты — внешний ревьювер. Проверяешь Sprint 3.3 проекта Surprise Arena.
Уровень ревью: **Sprint Final**.

## Контекст проекта

- **Surprise Arena** — PvP-игра с боями яиц, рейтингами, коллекцией фигурок
- Стек: Preact + TypeScript (клиент), Node.js + Colyseus + PostgreSQL (сервер), shared пакет
- Monorepo: `client/`, `server/`, `shared/`, `config/`
- Комментарии в коде — на русском, идентификаторы — на английском

## Что проверять

### Фокус 1: Архитектура
- Server-authority: клиент — дисплей, сервер — источник истины
- Разделение по слоям: routes → services → DB
- Shared contracts — обратная совместимость
- Клиент использует формулы из shared/ только для подсказок (hints), не для авторитетных расчётов

### Фокус 2: Безопасность
- SQL injection (параметризация)
- XSS (экранирование пользовательского ввода)
- Авторизация (authMiddleware на всех endpoints)
- Утечка данных (внутренние ошибки не раскрываются)

### Фокус 3: Паттерны
- Консистентность с кодовой базой
- Scroll listener cleanup (утечки памяти)
- Signal-based state management (Preact signals)

## PR-ы спринта (2 штуки)

### PR #14 — fix: Sprint 3.3 P1 hotfix
**Изменения:** 3 файла, +22 −6

1. **CollectionService.ts** — safe Date parse в `mapRow()`: fallback на `new Date()` при null `obtained_at`
2. **ShopScreen.tsx** — `errorMessage.value = 'Ошибка загрузки магазина...'` в catch загрузки каталога
3. **BattleAttackerScreen.tsx** — использует `calcDefendHold()` вместо `calcLoss()` для целей в Лиге сюрпризов. `exitThreshold=300` захардкожен (TODO). Подсказка "(Цель на пороге лиги)" при gain=0.

### PR #15 — feat: Sprint 3.3 UI polish (7 issues)
**Изменения:** 6 файлов, +204 −9

1. **MainScreen.tsx** — иконки 🎫/💎 перед ресурсами
2. **BattleAttackerScreen.tsx** — подсказка о фигурке при поражении: `getRarityByPosition()` по breakRarity тирам, emoji + русское название редкости. Только для Лиги сюрпризов.
3. **JournalScreen.tsx** — кнопка "Отомстить" только при серверном `canRevenge` (не для исходящих атак). Детализация ежечасного приза: тип + количество из `entry.meta`.
4. **LeaderboardScreen.tsx** — (a) бейдж "⏳ Перезарядка" для целей на cooldown; (b) floating badge позиции игрока — sticky к верху/низу при прокрутке, scroll-to-me по клику, cleanup scroll listener в useEffect.
5. **LeaderboardService.ts** — bulk-запрос cooldown из `surprise_raid_cooldowns` (один SELECT вместо N+1), `cooldownSet: Set<string>` для маппинга.
6. **contracts.ts** — `hasCooldown?: boolean` в `LeaderboardEntry` (optional, обратная совместимость).

## Инструкция

1. Прочитай каждый PR: `git diff master...<branch>`
2. Для контекста прочитай файлы целиком
3. Проверь по трём фокусам (архитектура, безопасность, паттерны)
4. Выведи вердикт:

```
## Sprint Final Review — Архитектура и Безопасность

### Общий вердикт: [APPROVED / CHANGES_REQUESTED / ESCALATION]

### PR #14 (hotfix): [OK / ISSUE]
[описание]

### PR #15 (ui-polish): [OK / ISSUE]
[описание]

### Кросс-PR анализ
- Конфликты между PR?
- Общие риски?

### Итог для оператора
[1-3 предложения]
```

## Ветки

```bash
git fetch origin
git diff master...origin/sprint-3.3/hotfix
git diff master...origin/sprint-3.3/ui-polish
```
