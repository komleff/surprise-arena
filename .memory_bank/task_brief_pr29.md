---
name: Task Brief PR#29 — GH#26 Full Regression Test
description: Переписать регрессионный тест для проверки реального поведения DuelRoom
type: project
---

# Task Brief: PR #29 — GH#26 Full Regression Test

**Приоритет:** P1  
**Статус:** TODO  
**Зависимости:** DuelRoom.ts phase machine  

---

## Контекст

GH#26 баг: атакующий видел действие защитника в broadcast сообщениях вместо ожидания результата.

Текущий тест в PR #29:
- ❌ Не проходит через реальную логику DuelRoom.ts
- ❌ Не эмулирует client messages (onMessage handlers)
- ❌ Не проверяет фактические broadcast payloads
- ❌ Ручное присваивание `duelState` → **tautology** (проверяет сам себя)

Нужен тест, который:
1. Проходит через реальные обработчики сообщений
2. Проверяет порядок фазовых переходов
3. Верифицирует broadcast payloads в правильном порядке
4. Падает на сломанной логике, зелёный на рабочей

---

## Задачи

### Task 1: Переписать тест на реальную логику DuelRoom

**Файл:** `server/src/rooms/DuelRoom.test.ts` → заменить текущий тест GH#26

**Из этого:**
```typescript
it('GH#26: broadcast сообщения содержат правильные действия обеих сторон', () => {
  const room = new DuelRoom() as any
  room.duelState = { ... } // ❌ ручное присваивание
  room.broadcast = vi.fn()
  room.handleDefenderChoice(Action.Defend) // вызов напрямую
  const defenderMsg = broadcastMessages.find(...)
  expect(defenderMsg?.data.action).toBe(Action.Defend)
})
```

**В это:**
```typescript
it('GH#26: attacker_choice и defender_choice отправляют правильные broadcast сообщения', () => {
  // 1. Setup: инициализировать DuelRoom с двумя клиентами (attacker, defender)
  // 2. Act: эмулировать client messages через onMessage handlers
  // 3. Assert: проверить broadcast payloads в правильном порядке
})
```

---

### Task 2: Эмулировать реальный flow с двумя клиентами

**Логика:**
1. Создай fake Colyseus clients (attacker и defender)
2. Создай DuelRoom и добавь обоих клиентов через `onJoin`
3. Отправь сообщения ATTACKER_CHOICE и DEFENDER_CHOICE как реальные клиенты

**Пример структуры:**
```typescript
it('GH#26: attacker_choice и defender_choice отправляют broadcast в правильном порядке', () => {
  const room = new DuelRoom() as any
  
  // Setup: mock Colyseus infrastructure
  const fakeAttackerClient = { sessionId: 'attacker-123' }
  const fakeDefenderClient = { sessionId: 'defender-456' }
  
  const broadcastLog: Array<{ type: string, data: any }> = []
  room.broadcast = vi.fn((type, data) => {
    broadcastLog.push({ type, data })
  })
  
  // Initialize room options (из кэша как в реальности)
  const duelId = 'test-duel-123'
  cache.set(`duelOptions:${duelId}`, {
    duelId,
    attackerId: 'attacker-123',
    defenderId: 'defender-456',
    // ... полные опции
  })
  
  // onCreate + onJoin
  room.clock = { start: vi.fn(), setTimeout: vi.fn() }
  room.registerMessageHandlers = vi.fn()
  room.setPatchRate = vi.fn()
  room.onCreate({ duelId })
  room.onJoin(fakeAttackerClient, { joinToken: 'attacker-token' })
  room.onJoin(fakeDefenderClient, { joinToken: 'defender-token' })
  
  // Act: attacker sends choice
  room.onMessage(DUEL_MSG.ATTACKER_CHOICE, fakeAttackerClient, { action: Action.Attack })
  
  // Act: defender sends choice
  room.onMessage(DUEL_MSG.DEFENDER_CHOICE, fakeDefenderClient, { action: Action.Defend })
  
  // Assert: broadcast messages
  const attackerMsg = broadcastLog.find(m => m.type === DUEL_MSG.ATTACKER_CHOSEN)
  expect(attackerMsg?.data.action).toBe(Action.Attack)
  
  const defenderMsg = broadcastLog.find(m => m.type === DUEL_MSG.DEFENDER_CHOSEN)
  expect(defenderMsg?.data.action).toBe(Action.Defend)
  
  // Assert: order matters (attacker first, then defender)
  const attackerIdx = broadcastLog.findIndex(m => m.type === DUEL_MSG.ATTACKER_CHOSEN)
  const defenderIdx = broadcastLog.findIndex(m => m.type === DUEL_MSG.DEFENDER_CHOSEN)
  if (attackerIdx >= 0 && defenderIdx >= 0) {
    expect(attackerIdx).toBeLessThan(defenderIdx)
  }
})
```

**Критерии:**
- Тест должен вызывать реальные `onMessage` handlers (не `handleDefenderChoice` напрямую)
- Тест должен проверять actual broadcast payloads (не вручную выставленные значения)
- Тест должен падать, если broadcast не отправляется
- Тест должен падать, если payload содержит неправильное действие

---

### Task 3: Не мокать предмет проверки

**Плохо:**
```typescript
room.duelState = { ... } // ручное присваивание — это то, что мы проверяем
room.handleDefenderChoice = vi.fn() // мокируем сам обработчик
```

**Хорошо:**
```typescript
// Не мокируем обработчики, пусть выполняются реально
// Мокируем только transport (broadcast, Colyseus infrastructure)
room.broadcast = vi.fn() // ок — это транспорт
room.send = vi.fn() // ок — это транспорт
room.onMessage() // не мокируем — это то, что тестируем
```

**Проверка:** 
- Тест падает, если удалить вызов `handleDefenderChoice` из обработчика
- Тест падает, если удалить `broadcast(DUEL_MSG.DEFENDER_CHOSEN, ...)`

---

### Task 4: Верифицировать фазовые переходы

Добавить проверку, что фазовая машина переходит правильно:

```typescript
// После каждого шага проверять фазу
room.duelState.phase === DuelPhase.AttackerChoice // после attacker join
room.duelState.phase === DuelPhase.DefenderChoice // после defender choice
room.duelState.phase === DuelPhase.Resolving // после resolver trigger
```

**Критерий:** Фазы совпадают с ожиданиями.

---

### Task 5: Убедиться, что тест валидирует регрессию

**Перед финализацией теста:**

1. **Сломай логику намеренно** в DuelRoom.ts:
   ```typescript
   // Закомментируй строку broadcast в handleDefenderChoice
   // this.broadcast(DUEL_MSG.DEFENDER_CHOSEN, chosenMsg)
   ```
   
2. **Запусти тест:**
   ```bash
   npm run test -- src/rooms/DuelRoom.test.ts
   ```
   
3. **Проверь, что тест падает** ❌
   
4. **Верни логику:**
   ```typescript
   this.broadcast(DUEL_MSG.DEFENDER_CHOSEN, chosenMsg)
   ```
   
5. **Запусти тест снова:**
   ```bash
   npm run test -- src/rooms/DuelRoom.test.ts
   ```
   
6. **Проверь, что тест зелёный** ✅

Если тест не падает при отсутствии broadcast → это не регрессионный тест.

---

## Чек-лист

- [ ] Task 1: Тест переписан на реальную логику DuelRoom (не ручное присваивание)
- [ ] Task 2: Эмулирует двух клиентов и отправляет messages через onMessage handlers
- [ ] Task 3: Не мокирует обработчики, только transport (broadcast, send)
- [ ] Task 4: Проверяет фазовые переходы (AttackerChoice → DefenderChoice → Resolving)
- [ ] Task 5a: Удалил broadcast → тест падает ❌
- [ ] Task 5b: Вернул broadcast → тест зелёный ✅
- [ ] Task 5c: Удалил правильное action из payload → тест падает ❌
- [ ] Task 5d: Вернул action → тест зелёный ✅
- [ ] npm run test — все DuelRoom тесты passing (3 total: clock + timeout + GH#26)
- [ ] npm run build — success

---

## Структура финального теста

```
describe('DuelRoom таймауты', () => {
  it('запускает clock в onCreate, чтобы таймеры фаз срабатывали', () => { ... })
  
  it('по таймауту defender_choice делает auto-defend и переводит бой в resolving', () => { ... })
  
  it('GH#26: attacker_choice и defender_choice отправляют broadcast в правильном порядке', () => {
    // новый полный тест с двумя клиентами
  })
})
```

---

## Примечания

- Используй существующий DuelRoom.test.ts, не создавай новый файл
- Сохрани первые два теста (clock + timeout) — они работают и полезны
- Новый тест GH#26 должен заменить старый
- Смотри DuelRoom.ts lines 220-260 для примера registerMessageHandlers
- DUEL_MSG constants уже в shared/src/surprise/duel.ts
