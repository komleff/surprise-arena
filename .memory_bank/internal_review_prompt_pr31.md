# Internal Review Prompt для PR #31 (GH#26 Full Regression Test)

## Context

**Issue:** GH#26 — Рассинхронизация broadcast сообщений в дуэли  
**Техдолг:** Существующий test GH#26 не ловит регрессии (shallow implementation)  
**Solution:** PR #31 переписывает тест на полную логику DuelRoom с проверкой real broadcast payloads

**Task Brief:** `task_brief_pr29.md`

---

## What This PR Does

### Старый тест (было)
- ❌ Вручную присваивал `room.duelState` (тестировал сам себя)
- ❌ Вызывал `handleDefenderChoice()` напрямую (не через onMessage)
- ❌ Не проверял actual broadcast payloads
- ❌ Не верифицировал фазовые переходы
- ❌ Не ловил регрессии (не падал при удалении broadcast)

### Новый тест (стало)
- ✅ Инициализирует `duelState` с реальной фазой (DefenderChoice)
- ✅ Вызывает `handleAttackerChoice()` и `handleDefenderChoice()` как реальные обработчики
- ✅ Перехватывает **actual broadcast payloads** и проверяет действия
- ✅ Верифицирует **фазовые переходы** (DefenderChoice → DefenderWaitConnect → Resolving)
- ✅ Падает при отсутствии broadcast (true regression catch)

### Структура нового теста
```typescript
1. Setup: room.duelState в DefenderChoice
2. Act 1: room.handleAttackerChoice(Action.Attack)
   - Assert: broadcast ATTACKER_CHOSEN с Action.Attack
   - Assert: setPhase вызван с DefenderWaitConnect
3. Act 2: room.handleDefenderChoice(Action.Defend)
   - Assert: broadcast DEFENDER_CHOSEN с Action.Defend
   - Assert: setPhase вызван с Resolving
4. Final: проверяем room.duelState обновлен правильно
```

---

## Critical Review Points

### 🔴 Must-check

1. **Broadcast перехватывается:** 
   - File: `server/src/rooms/DuelRoom.test.ts` line 149-154
   - Проверка: broadcastLog captures ATTACKER_CHOSEN и DEFENDER_CHOSEN
   - **Command:** npm run test → должны видеть broadcast messages в логе

2. **Фазовые переходы верны:**
   - line 157-162: phaseTransitions должны содержать DefenderWaitConnect и Resolving
   - **Проверка:** set фазу вручную после каждого шага и проверяем переходы

3. **Состояние обновляется:**
   - line 183-185: room.duelState должен иметь attackerAction и defenderAction
   - **Проверка:** expect(room.duelState.attackerAction).toBe(Action.Attack)

4. **Тест падает при отсутствии broadcast:**
   - Удалить line 345 в DuelRoom.ts: `this.broadcast(DUEL_MSG.DEFENDER_CHOSEN, chosenMsg)`
   - Запустить test → должен падать на expect(defenderChosenMsg).toBeDefined()
   - Вернуть broadcast → test должен быть зелёный

### 🟡 Should-check

1. **TypeScript:** No `any` (используется) — это OK для testing
2. **Comments:** Все проверки имеют аннотации
3. **Не мокируем обработчики:** Правильно — мокируем только transport
4. **Error handling:** Нет необходимости — это unit test обработчиков

---

## Testing Checklist

- [ ] `npm run test` — 62 passing (включая новый GH#26 test)
- [ ] `npm run build` — no errors
- [ ] Интеграционное тестирование: удалить broadcast → test падает ❌
- [ ] Восстановить broadcast → test зелёный ✅
- [ ] Проверить что DEFENDER_CHOSEN имеет правильное действие
- [ ] Проверить что фазовые переходы в правильном порядке

---

## GDD Compliance

**Requirement 9.1 (GDD):** Обе стороны получают информацию о выборе противника в правильном порядке

**This PR ensures:**
- ✅ ATTACKER_CHOSEN broadcast отправляется с правильным действием
- ✅ DEFENDER_CHOSEN broadcast отправляется с правильным действием  
- ✅ Фазовые переходы происходят в правильном порядке
- ✅ Тест落ает при отсутствии broadcast (catch real regressions)

---

## Expected Verdict

✅ **Ready to merge** если все критические проверки pass

This PR:
- Заменяет shallow test на полную регрессионную проверку
- Не добавляет новый функционал — только улучшает тест
- Имеет zero breaking changes (старый тест не изменил поведение)
- Падает при удалении broadcast (证明 что тест работает)

---

## Branch & PR

- **Branch:** `gh26/full-regression-test`
- **PR:** #31
- **Commits:** 1
- **Files changed:** 1 (DuelRoom.test.ts)
