---
name: GH#25 & GH#26 — План архитектурных исправлений
description: Корневые проблемы в логике укрытия и синхронизации дуэли + план их решения
type: project
---

# GH#25 & GH#26 — План архитектурных исправлений

**Статус:** Документирован как техдолг после PR #28 и #29  
**Дата:** 2026-04-01

---

## Проблема 1: GH#25 — Охота из укрытия (Корневая причина)

### Текущее состояние
- ✅ **UI-уровень:** hideUntil добавлен в bootstrap, таймер показывает статус в MainScreen
- ❌ **Серверный уровень:** POST /hunt/start не проверяет укрытие атакующего перед стартом
- ❌ **Race condition:** После начала охоты укрытие снимается только best-effort в try/catch

### Корневая причина
File: `server/src/meta/routes/surprise.ts` (маршрут POST /hunt/start)
- Нет проверки `if (profile.hideUntil > NOW())` перед матчмейкингом
- hideService.stopHide() в try/catch с проглатыванием ошибки
- Нет валидации на уровне транзакции БД

### План исправления

#### Шаг 1: Серверная валидация в POST /hunt/start
```typescript
// server/src/meta/routes/surprise.ts - POST /hunt/start
async (req, res) => {
  const profile = await eggProfileService.getById(profileId)
  
  // Добавить проверку
  if (eggProfileService.isHidden(profile)) {
    return res.status(400).json({
      error: 'HUNT_NOT_ALLOWED',
      message: 'Охота недоступна — вы в укрытии'
    })
  }
  
  // ... продолжение маршрута
}
```

#### Шаг 2: Удалить best-effort снятие укрытия из DuelRoom
```typescript
// server/src/rooms/DuelRoom.ts - removeHide() в doResolve()
// УДАЛИТЬ или переместить в серверный settlement, а не в комнате
```

#### Шаг 3: Согласовать UI правило на всех экранах
- **HideScreen:** "Охота и рейд недоступны" (текущее — OK)
- **MainScreen:** Баннер-предупреждение только (без кнопки охоты при укрытии) 
- **LeaderboardScreen:** Кнопка «Атака» disabled если в укрытии
- **ProfileScreen:** Кнопка рейда disabled если цель в укрытии (текущее — OK)
- **JournalScreen:** Кнопка мести disabled если в укрытии (текущее — OK)

### Критерии успеха
- [ ] POST /hunt/start возвращает 400 если профиль в укрытии
- [ ] hideUntil-таймер в MainScreen остаётся (уже done в PR #28)
- [ ] Все экраны консистентны в отключении кнопок действий
- [ ] Нет best-effort снятия укрытия в DuelRoom

---

## Проблема 2: GH#26 — Рассинхронизация фазовых сообщений Colyseus

### Текущее состояние
- ✅ **Логика обработки:** handleAttackerChoice() и handleDefenderChoice() работают правильно
- ❌ **Регрессионный тест:** PR #29 не проходит через реальную фазовую логику и race conditions
- ❌ **Потенциальный баг:** ATTACKER_CHOSEN/DEFENDER_CHOSEN могут отправляться в неправильный момент фазы

### Корневая причина
File: `server/src/rooms/DuelRoom.ts` - фазовый конечный автомат Colyseus
- Может быть race condition между onMessage(ATTACKER_CHOICE) и onMessage(DEFENDER_CHOICE)
- Broadcast messages отправляются до фазового перехода — может быть рассинхрон на клиенте
- Отсутствует интеграционный тест с полной последовательностью client → handler → broadcast

### План исправления

#### Шаг 1: Усилить регрессионный тест (PR #29)
```typescript
// Вместо вызова handleDefenderChoice() напрямую:
// 1. Эмулировать подключение двух клиентов (attacker, defender)
// 2. Отправить сообщения через onMessage (как реальный клиент)
// 3. Перехватить broadcast и проверить payloads

it('GH#26: последовательность attacker_choice → defender_choice синхронизирована', () => {
  // 1. Set up room с двумя клиентами
  // 2. attacker sends ATTACKER_CHOICE
  // 3. defender sends DEFENDER_CHOICE
  // 4. Проверить: оба CHOSEN сообщения имеют правильные действия и отправлены в правильный порядок
})
```

#### Шаг 2: Проверить порядок broadcast vs phase transition
```typescript
// Убедиться, что:
// 1. ATTACKER_CHOSEN broadcast отправляется ДО фазового перехода
// 2. DEFENDER_CHOSEN broadcast отправляется ДО фазового перехода к Resolving
// 3. BattleWaitScreen правильно обрабатывает оба сообщения в правильном порядке
```

#### Шаг 3: Добавить интеграционный тест боя
```typescript
// Полный цикл: create → attacker_join → defender_join → 
// attacker_choice → defender_choice → resolve → settlement
```

### Критерии успеха
- [ ] Регрессионный тест проходит через полную фазовую логику (не мокирует handlers)
- [ ] Тест проверяет actual broadcast payloads (не вручную выставленные значения)
- [ ] Интеграционный тест проходит полный цикл боя
- [ ] Нет race conditions между client messages

---

## Сводка техдолга

| Issue | PR | Статус | План | Приоритет |
|-------|----|---------|----|-----------|
| GH#25 корневая | #28 | Partial fix (UI only) | Server-side validation + UI consistency | P1 |
| GH#26 корневая | #29 | Partial fix (shallow test) | Full integration test + race condition check | P1 |

**Рекомендация:**
- Мержить PR #28 и #29 как partial fixes с пометкой "partial: true" и ссылкой на этот план
- Создать две новые P1-задачи для полного исправления
- Добавить в GDD v1.0.4 требование серверной валидации укрытия
