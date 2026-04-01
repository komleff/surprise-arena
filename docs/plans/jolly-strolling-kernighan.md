# Plan: GH#25 Full Fix — Серверная валидация укрытия + UI консистентность

## Context

GDD 9.3: "В укрытии нельзя атаковать и нельзя быть атакованным."

PR #28 (смержен) закрыл только UI/контрактный уровень: добавил `hideUntil` в bootstrap и таймер в MainScreen.
**Техдолг, который закрывает этот план:**
- POST /hunt/start, /raid/start, /revenge/start не проверяют укрытие атакующего
- Укрытие снимается best-effort ПОСЛЕ создания дуэли — возможен рассинхрон состояния
- 4 экрана разрешают бой через `window.confirm` вместо `disabled` кнопки

---

## Шаги реализации

### 1. `server/src/meta/routes/surprise.ts` — POST /hunt/start

После строки 113 (конец блока `if (!profile)`) добавить:
```typescript
if (eggProfileService.isHidden(profile)) {
  return res.status(400).json({ error: 'attacker_hidden', message: 'Нельзя атаковать из укрытия' })
}
```

Строки 230–240 — удалить только вызов `hideService.stopHide()` (строка 237), оставить снятие щита:
```typescript
// БЫЛО:
try {
  if (eggProfileService.isShielded(profile)) {
    await eggProfileService.removeShield(profileId)
  }
  await hideService.stopHide(profileId)           // ← УДАЛИТЬ эту строку
} catch (shieldErr) { ... }

// СТАЛО:
try {
  if (eggProfileService.isShielded(profile)) {
    await eggProfileService.removeShield(profileId)
  }
} catch (shieldErr) { ... }
```

### 2. `server/src/meta/routes/surprise.ts` — POST /raid/start

Аналогично шагу 1. Вставить проверку после строки 284 (`if (!profile)`). Удалить `stopHide` из строки ~415.

### 3. `server/src/meta/routes/surprise.ts` — POST /revenge/start

Аналогично шагу 1. Вставить проверку после строки ~461 (`if (!profile)`). Удалить `stopHide` из строки ~571.

### 4. `client/src/ui/components/MainScreen.tsx` — кнопка «Охота»

`canAct` (~строка 501): `const canAct = hasTickets` → `const canAct = hasTickets && !isHidden`

Убрать `confirm` при укрытии из обработчика `handleHunt` (~строки 417-421).

### 5. `client/src/ui/components/LeaderboardScreen.tsx` — кнопка «Рейд»

`disabled` (~строка 484): `disabled={!canRaid || loading}` → `disabled={!canRaid || loading || !!myProfile?.isHidden}`

Убрать `confirm` при укрытии из `handleRaid` (~строки 328-343). Переменную `myProfile` взять из `profileData.value?.profile`.

### 6. `client/src/ui/components/JournalScreen.tsx` — кнопка «Отомстить»

`disabled` (~строка 395): `disabled={loading}` → `disabled={loading || !!profileData.value?.profile?.isHidden}`

Убрать `confirm` при укрытии из `handleRevenge` (~строки 319-334).

### 7. `client/src/ui/components/ProfileScreen.tsx` — кнопка «Рейд»

В вычислении `canDoRaid` (~строка ~480): добавить `&& !myProfile?.isHidden`.

Убрать `confirm` при укрытии из `handleRaid` (~строки 370-385).

### 8. `server/src/meta/routes/surprise.test.ts` — создать файл с регрессионными тестами

Два теста через express + `node:http`:
- `POST /hunt/start` с атакующим в укрытии → 400, `error: 'attacker_hidden'`
- `POST /raid/start` с атакующим в укрытии → 400, `error: 'attacker_hidden'`

Мокировать: `eggProfileService`, `ticketWalletService`, `huntMatchmaker`, `hideService`, `duelCoordinator`, `raidService`, `authMiddleware` (инжектировать `profileId` через заголовок).

**Паттерн теста:**
```typescript
vi.mocked(eggProfileService.getById).mockResolvedValue(hiddenProfile)
vi.mocked(eggProfileService.isHidden).mockReturnValue(true)
const result = await makeRequest(server, 'POST', '/hunt/start')
expect(result.status).toBe(400)
expect(result.body).toMatchObject({ error: 'attacker_hidden' })
```

---

## Порядок выполнения

1. Шаги 1–3 (сервер) — параллельно в одном файле
2. Шаги 4–7 (UI) — параллельно, не зависят от сервера
3. Шаг 8 (тесты) — после шагов 1–3

---

## Verification

```bash
# Компиляция
npm run build

# Все тесты зелёные (включая новые)
npm run test

# Нет stopHide в hunt/raid/revenge маршрутах
grep -n 'stopHide' server/src/meta/routes/surprise.ts
# Ожидается: только строки для /hide/buy и /hide/stop эндпоинтов

# Три вхождения attacker_hidden
grep -c 'attacker_hidden' server/src/meta/routes/surprise.ts
# Ожидается: 3

# Нет confirm про укрытие в UI компонентах  
grep -rn 'isHidden.*confirm\|confirm.*укрытие' client/src/ui/components/
# Ожидается: нет результатов
```
