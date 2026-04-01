---
name: Task Brief PR#28 — GH#25 Full Fix
description: Полное исправление охоты из укрытия (серверная валидация + UI консистентность)
type: project
---

# Task Brief: PR #28 — GH#25 Full Fix

**Приоритет:** P1  
**Статус:** TODO  
**Зависимости:** GDD 9.3 (охота запрещена в укрытии)  

---

## Контекст

GDD 9.3: "В укрытии нельзя атаковать и нельзя быть атакованным."

Текущая реализация POST /hunt/start:
- ❌ Не проверяет укрытие перед матчмейкингом
- ❌ Снимает укрытие только best-effort ПОСЛЕ создания дуэли
- ❌ Состояние может остаться неконсистентным

UI несоответствие:
- HideScreen: "Охота недоступна"
- MainScreen/LeaderboardScreen: разрешают бой после confirm
- Клиент видит противоречивые сигналы

---

## Задачи

### Task 1: Серверная валидация (fail-fast)
**Файл:** `server/src/meta/routes/surprise.ts` → POST /hunt/start

**До** матчмейкинга и списания билетов добавить проверку:
```typescript
// После получения профиля (строка 107)
if (eggProfileService.isHidden(profile)) {
  huntMatchmaker.unregisterOnline(profileId) // если уже зарегистрирован
  return res.status(400).json({
    error: 'HUNT_NOT_ALLOWED',
    message: 'Охота недоступна — вы находитесь в укрытии'
  })
}
```

**Проверка:** Запрос от игрока в укрытии должен вернуть 400 до списания билетов.

---

### Task 2: Убрать best-effort снятие укрытия

**Файл:** `server/src/meta/routes/surprise.ts` → строки 230-240

**Удалить** блок best-effort:
```typescript
// УДАЛИТЬ ЭТИ СТРОКИ:
try {
  if (eggProfileService.isShielded(profile)) {
    await eggProfileService.removeShield(profileId)
  }
  await hideService.stopHide(profileId)
} catch (shieldErr) {
  console.error('[surprise/hunt/start] Ошибка снятия щита/укрытия (не фатально):', shieldErr)
}
```

**Причина:** 
- Укрытие должно быть валидировано ДО дуэли (Task 1)
- Щит снимается через DuelRoom.ts после начала боя (существующая логика)
- best-effort в try/catch может оставить состояние неконсистентным

**Проверка:** Нет логирования ошибки снятия укрытия в маршруте.

---

### Task 3: UI консистентность на 5 экранах

Все входные точки боя должны быть disabled, если профиль в укрытии:

#### 3a. MainScreen.tsx
- Кнопка "⚔ Охота" — disabled если `profile.isHidden`
- Баннер "💤 Укрытие" с таймером (уже есть из PR #28, использовать hideUntil)

**Проверка:** `isHidden && <button disabled>` → кнопка неактивна

#### 3b. LeaderboardScreen.tsx
- Кнопка "Атака" в строке противника — disabled если `myProfile.isHidden`

**Проверка:** Кнопка в таблице рейтинга disabled

#### 3c. JournalScreen.tsx
- Кнопка "Месть" в журнале — disabled если `myProfile.isHidden`

**Проверка:** Кнопка revenge disabled

#### 3d. ProfileScreen.tsx (просмотр чужого профиля)
- Кнопка "Рейд" на чужом профиле — disabled если **цель** в укрытии или `myProfile.isHidden`

**Проверка:** Кнопка disabled для скрытых целей

#### 3e. HideScreen.tsx
- Уже корректно показывает "Охота и рейд недоступны" — **оставить как есть**
- Добавить таймер из hideUntil bootstrap (не текущий расчет)

**Проверка:** Все 5 экранов показывают единый UX

---

### Task 4: Переиспользовать hideUntil из bootstrap

**Файл:** `client/src/ui/components/` → все 5 экранов

Вместо локального расчета времени укрытия использовать `profileData.value?.profile?.hideUntil`:

```typescript
// НЕ делай так:
const hideTime = profile.hideUntil 
  ? new Date(profile.hideUntil).getTime() - Date.now()
  : null

// Делай так (используй состояние из MainScreen):
const isHidden = profile.isHidden
const hideUntilTime = profile.hideUntil // ISO string из bootstrap
```

**Проверка:** 
- HideScreen показывает таймер из того же `profile.hideUntil`
- MainScreen и HideScreen в синхронизации (один источник данных)

---

### Task 5: Регрессионные тесты

#### 5a. Server test: POST /hunt/start для игрока в укрытии
**Файл:** `server/src/meta/routes/surprise.test.ts` (создать если не существует)

```typescript
it('POST /hunt/start возвращает 400 если атакующий в укрытии', async () => {
  // 1. Setup: создай профиль с active hideUntil (больше NOW)
  // 2. Act: отправь POST /hunt/start
  // 3. Assert: 
  //    - status 400
  //    - error: 'HUNT_NOT_ALLOWED'
  //    - билеты не списаны
})
```

**Критерий:** Тест должен падать без проверки укрытия и зелёный с ней.

#### 5b. Server test: POST /raid/start для игрока в укрытии
То же самое для рейда (если логика аналогична).

#### 5c. UI test: MainScreen и HideScreen используют один hideUntil
**Файл:** `client/src/ui/components/MainScreen.test.ts` (если существует)

```typescript
it('MainScreen и HideScreen показывают одинаковый таймер укрытия', async () => {
  // 1. Setup: bootstrap с active hideUntil
  // 2. Render MainScreen
  // 3. Render HideScreen
  // 4. Assert: оба показывают одинаковое оставшееся время
})
```

**Критерий:** Гарантирует UI консистентность.

---

## Чек-лист

- [ ] Task 1: Проверка укрытия в POST /hunt/start (fail-fast)
- [ ] Task 2: Убрана best-effort логика снятия укрытия
- [ ] Task 3: MainScreen.tsx — кнопка охоты disabled
- [ ] Task 3: LeaderboardScreen.tsx — кнопка атаки disabled
- [ ] Task 3: JournalScreen.tsx — кнопка мести disabled
- [ ] Task 3: ProfileScreen.tsx — кнопка рейда disabled
- [ ] Task 3: HideScreen.tsx — таймер из hideUntil bootstrap
- [ ] Task 4: Все экраны используют `profile.hideUntil` (не локальный расчет)
- [ ] Task 5a: Серверный тест на /hunt/start с укрытием
- [ ] Task 5b: Серверный тест на /raid/start с укрытием
- [ ] Task 5c: UI тест на консистентность таймеров
- [ ] npm run build — success
- [ ] npm run test — все тесты зелёные + новые passing

---

## Примечания

- hideUntil already in bootstrap из PR #28, используй его
- isHidden = (hideUntil !== undefined && hideUntil > NOW)
- Все 5 экранов должны получать isHidden из одного профиля
- Task 2 (убрать best-effort) — критически важный для консистентности
