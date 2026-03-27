# Баг: бой зависает на «ОЖИДАНИЕ ОТВЕТА» после выбора атаки

## Контекст

После выбора нападающим действия «Атака» экран BattleWaitScreen показывает «ОЖИДАНИЕ ОТВЕТА...», таймер доходит до 00:00, и UI зависает навсегда — переход на экран результата не происходит. Причина — комбинация трёх багов: необработанный async-вызов на сервере, нереактивное отслеживание ошибок на клиенте и отсутствие автоперехода при подключении защищающегося.

---

## Найденные баги

### Баг 1 (Critical — Server): `doResolve()` fire-and-forget

**Файл:** [DuelRoom.ts:259](server/src/rooms/DuelRoom.ts#L259)

`setPhase()` — синхронный метод. На строке 259 он вызывает `this.doResolve()` — **async** метод — без `await` и без `.catch()`. Если что-то бросит исключение до try/catch (строки 398–433: конструирование input, вызов `resolveOutcome()`), промис отклоняется без обработки. Комната остаётся в фазе `Resolving` навсегда — ни RESULT, ни ERROR не отправляется.

### Баг 2 (High — Client): BattleWaitScreen не реагирует на ошибки

**Файл:** [BattleWaitScreen.tsx:106](client/src/ui/components/BattleWaitScreen.tsx#L106)

Строка 106: `const currentError = duelError.value` — снимок сигнала, используется в `useEffect` deps. Если auto-tracking Preact signals не срабатывает (компонент не ре-рендерится), ошибка от сервера никогда не обрабатывается. Поллинг `duelResult` (строка 148) работает через `setInterval`, но аналогичного поллинга для `duelError` нет.

### Баг 3 (Medium — Server): Защищающийся подключается, но фаза не переключается

**Файл:** [DuelRoom.ts:138](server/src/rooms/DuelRoom.ts#L138)

При `onJoin()` второго клиента устанавливается `defenderSessionId`, но фаза не меняется. Комната ожидает сообщение `DEFENDER_CONNECT`, которое клиент **никогда не отправляет** (функция `sendDefenderConnect()` не существует в DuelClient). Бой ждёт 10с таймаут → auto-defend. Не зависание, но лишняя задержка.

---

## План исправлений

### 1. DuelRoom.ts — серверные баги 1 + 3

#### 1a. Добавить `.catch()` на вызов `doResolve()` (строка 259)

```typescript
case DuelPhase.Resolving:
  this.doResolve().catch((err) => {
    console.error('[DuelRoom] Критическая ошибка doResolve:', err)
    this.handleResolveFatalError()
  })
  break
```

#### 1b. Перенести конструирование input ВНУТРЬ try/catch в `doResolve()` (строки 398–433 → внутрь try на строке 436)

Весь код от `const input: DuelInput` до `const outcome = resolveOutcome(input, duelConfig)` переместить под `try {`. Это гарантирует перехват исключений от `resolveOutcome()`.

#### 1c. Добавить метод `handleResolveFatalError()`

```typescript
private handleResolveFatalError(): void {
  if (this.duelState.phase !== DuelPhase.Resolving) return

  import('../meta/services/DuelCoordinator')
    .then(({ DuelCoordinator }) => DuelCoordinator.clearActiveDuel(this.opts.attackerId))
    .catch(() => {})

  const errorMsg: DuelMsg_Error = {
    code: 'SETTLEMENT_FAILED',
    message: 'Ошибка применения результата боя',
  }
  this.broadcast(DUEL_MSG.ERROR, errorMsg)
  // Задержка перед disconnect — клиент должен получить ERROR до закрытия WS
  this.clock.setTimeout(() => this.disconnect(), 500)
}
```

Убрать дублирующий код ошибки из `catch` в `doResolve()` — вызывать `this.handleResolveFatalError()`.

#### 1d. Добавить safety timeout на фазу Resolving

Константа: `const RESOLVE_SAFETY_TIMEOUT_MS = 15_000`

В `setPhase`, case `Resolving`, после `doResolve().catch(...)`:
```typescript
this.activeTimer = this.clock.setTimeout(() => {
  console.error('[DuelRoom] Resolving safety timeout')
  this.handleResolveFatalError()
}, RESOLVE_SAFETY_TIMEOUT_MS)
```

`setPhase(Resolved)` при успехе вызовет `clearActiveTimer()` — таймер отменится автоматически.

#### 1e. Автопереход при подключении защищающегося в `onJoin()` (строка 138–150)

Добавить после установки `defenderSessionId` и отправки TARGET_INFO:
```typescript
if (this.duelState.phase === DuelPhase.DefenderWaitConnect) {
  this.setPhase(
    DuelPhase.DefenderChoice,
    runtimeConfig.battle.responseTimeout * 1000,
  )
}
```

### 2. BattleWaitScreen.tsx — клиентский баг 2

#### 2a. Добавить поллинг `duelError` в существующий интервал (строки 147–155)

```typescript
useEffect(() => {
  const check = window.setInterval(() => {
    if (duelResult.value) {
      window.clearInterval(check)
      pushScreen('battle-result')
      return
    }
    if (duelError.value) {
      window.clearInterval(check)
      errorMessage.value = duelError.value
      navigateTo('main')
    }
  }, 100)
  return () => window.clearInterval(check)
}, [])
```

#### 2b. Удалить устаревший `useEffect` для `currentError` (строки 159–163)

Удалить эффект и переменную `currentError` (строка 106) — обработка ошибок теперь в поллинге.

---

## Файлы для изменения

| Файл | Что менять |
|------|-----------|
| `server/src/rooms/DuelRoom.ts` | Баг 1 (catch + try/catch scope + safety timeout) + Баг 3 (onJoin auto-transition) |
| `client/src/ui/components/BattleWaitScreen.tsx` | Баг 2 (error polling) |

## Проверка

1. `npm run build` — сборка без ошибок
2. `npm run test` — 71 unit тест проходит
3. Ручная проверка: атака → бой должен завершиться, экран результата показывается
4. Проверка ошибки: если settlement падает, клиент получает ошибку и возвращается на главный экран
5. Проверка подключения защищающегося: при подключении второго клиента фаза сразу переключается на DefenderChoice (без 10с задержки)
