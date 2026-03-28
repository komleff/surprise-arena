# Sprint Final Review — GPT-5.4 (Архитектура, Безопасность, Паттерны)

## Роль

Ты — внешний ревьювер. Проверяешь Sprint 3.4 проекта Surprise Arena.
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
- Утечки памяти (setInterval cleanup, signal cleanup)
- Signal-based state management (Preact signals)

## Контекст спринта

Sprint 3.4 — фиксы по результатам тройного AI-аудита (Opus 4.6, GPT-5.4, GPT-5.3 Codex). 8 issues, 2 коммита кода + 1 review-fix.

### Коммит 1: `35d5d26` — основные фиксы (8 issues)

**Изменения:** 10 файлов (code), +159 −71

#### Server (6 фиксов):

1. **DuelSettlementService.ts** — F-04: `writeBattleLog()` теперь принимает `canRevenge` параметр. Ставит `can_revenge=true` для записей защитника-проигравшего. Бот-бои пропускаются через существующий `!isBotDefender` guard.

2. **DuelSettlementService.ts** — F-08: щит лидера теперь проверяет участие нового лидера в бою (`newLeader.id === input.attackerId || input.defenderId`). Без участия — щит не выдаётся (FR-12).

3. **surprise.ts /bootstrap** — F-06: маршрут делегирован `HomeAggregateService.getHomeData()`. Убрана ручная сборка (~70 строк). Теперь корректно: `expectedPrize` из `hourlyPrizeService`, `nextAt` привязан к часам, premium status из `premiumService`.

4. **surprise.ts /revenge/start** — F-03: добавлены `getRaidCost()`, `ticketWalletService.deduct()`, refund при ошибке. GDD 13: ответный рейд стоит обычную стоимость рейда.

5. **surprise.ts routes** — F-11: `eggProfileService.touchActivity(profileId)` после успешных `/hide/buy`, `/shop/buy-shards`, `/shop/buy-item`, `/shop/buy-vip`. GDD 9.7.

6. **HourlyPrizeService.ts** — F-16: `setInterval` заменён на `setTimeout` до следующей границы часа + `setInterval(3_600_000)`. Призы теперь в XX:00:00.

#### Shared (1 изменение):

7. **contracts.ts** — `shieldUntil?: string` добавлен в `BootstrapProfile` (optional, обратная совместимость).

#### Client (2 фикса):

8. **ProfileScreen.tsx** — F-12: `ownCollectionStats` signal + `useEffect` загружает `/collection` и показывает реальные `figurineCount`/`uniqueFigurineCount` вместо хардкоженных нулей.

9. **ShieldConfirmModal.tsx** (новый) — F-14: модал «Снять щит?» с таймером, кнопками «Снять»/«Оставить». Signal-based callback pattern.

10. **MainScreen.tsx** — shield check перед `handleHunt`: если `shieldUntil > now`, открывает модал.

11. **LeaderboardScreen.tsx** — тот же shield check перед `handleRaid`.

12. **main.tsx** — регистрация модала `shield-remove`.

#### HomeAggregateService.ts — `shieldUntil` в bootstrap response.

### Коммит 2: `5c2c954` — review fix

**Изменения:** 1 файл, +5

1. **ShieldConfirmModal.tsx** — добавлен `useEffect` cleanup: `shieldConfirmCallback.value = null` при размонтировании. Предотвращает stale callback при закрытии модала через backdrop.

## Внутреннее ревью (уже проведено)

Замечания внутреннего ревью:
1. ✅ Исправлено: stale callback при backdrop close
2. ⚠️ `isPremium`/`isVip` в bootstrap теперь из `premiumService.getStatus()` вместо `eggProfileService.isPremium()` — проверить эквивалентность
3. ⚠️ Low: если `ticketWalletService.refund()` бросит в catch `/revenge`, оригинальная ошибка теряется (паттерн идентичен `/raid`)

## Инструкция

1. Прочитай PR: `git diff master...sprint-3.4/audit-fixes`
2. Для контекста прочитай файлы целиком
3. Проверь по трём фокусам (архитектура, безопасность, паттерны)
4. Отдельно проверь замечания #2 и #3 внутреннего ревью
5. Выведи вердикт:

```
## Sprint Final Review — Архитектура и Безопасность

### Общий вердикт: [APPROVED / CHANGES_REQUESTED / ESCALATION]

### По фиксам
[Вердикт по каждому из 8 фиксов: OK / ISSUE]

### Замечания внутреннего ревью
[Подтверждение или опровержение замечаний #2, #3]

### Новые находки
[Если есть]

### Итог для оператора
[1-3 предложения]
```

## Ветки

```bash
git fetch origin
git diff master...origin/sprint-3.4/audit-fixes
```
