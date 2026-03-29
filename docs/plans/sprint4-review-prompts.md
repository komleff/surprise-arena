# Промпты для внешних AI-ревьюеров — Sprint 4 PR #19

## 1. Copilot / GitHub Code Review

```
Review PR #19 (sprint4/bugfixes → master) focusing on:

1. SECURITY (P0 payment verification):
   - Is HMAC-SHA256 verification in YandexPaymentVerifier.ts correct?
   - Can verifyPlatformPayment() be bypassed? Check all platformType branches.
   - Is fail-closed enforced for unknown/missing platformType?
   - Is timing-safe comparison properly implemented?
   - Can a client forge purchaseToken + signature?

2. GAME LOGIC (P1 bugfixes):
   - DuelResolver.ts: rigged matchmaking guard (mode === Hunt && league === Growth) — are there edge cases?
   - DuelRoom.ts: flee now goes through DefenderWaitConnect — can this cause phase machine deadlocks or timeout races?
   - DuelSettlementService.ts: tryUpgradeRarity is called before updateWeight — is the transaction order safe?
   - Is eggProfileService.getById() outside the settlement transaction acceptable for reading Premium/VIP status?

3. CLIENT:
   - ShopScreen.tsx: purchase → verify → consume flow — what happens if consume fails after server grants items?
   - JournalScreen.tsx: shield confirmation pattern matches MainScreen/LeaderboardScreen/ProfileScreen?
   - YandexAdapter.ts: are YaPayments/YaPurchase types correct for Yandex Games SDK?

Report as CRITICAL / WARNING / INFO.
```

## 2. ChatGPT / GPT-5.4 + Codex (Critical Review)

```
Ты Security + Game Logic ревьюер. PR #19 surprise-arena (sprint4/bugfixes → master).
17 файлов, +623/-37 строк. 2 коммита: payment verification (P0) + 5 P1 багфиксов.

ЗАДАНИЕ: Найди баги, уязвимости и логические ошибки. Не хвали код — только проблемы.

ФОКУС:

1. ПЛАТЕЖИ (YandexPaymentVerifier.ts, surprise.ts shop routes):
   - Можно ли обойти верификацию? Проверь ВСЕ ветки verifyPlatformPayment().
   - Что если JWT содержит platformType, которого нет в switch (например "ok", "telegram")?
   - Подпись: HMAC-SHA256(purchaseToken, appSecret) — это правильный формат для Яндекс Игр?
   - Race condition: может ли один purchaseToken быть использован дважды?
   - Клиент: что если purchase() успешен но buyShards() падает? Деньги списаны, осколки не выданы.

2. FLEE (DuelRoom.ts):
   - Раньше flee → auto-defend → resolve. Теперь flee → DefenderWaitConnect → DefenderChoice → resolve.
   - Что если защитник не подключается? Таймаут сработает? Какое действие по умолчанию?
   - Боты при flee теперь 67/33 вместо 100% defend — это меняет баланс. Осознанно?
   - handleAutoFlee тоже идёт в DefenderWaitConnect — правильно ли это при авто-побеге по таймауту?

3. RARITY UPGRADE (DuelSettlementService.ts):
   - tryUpgradeRarity вызывается с Math.random() — детерминизм в тестах?
   - eggProfileService.getById() читает ВНЕ транзакции — stale read?
   - Порядок: getRarityByPosition → tryUpgradeRarity → updateWeight. Что если getRarityByPosition вернёт position игрока который УЖЕ был обновлён другой параллельной транзакцией?

4. RIGGED MATCHMAKING (DuelResolver.ts):
   - Условие: !attackerWins && random === undefined && mode === Hunt && league === Growth
   - Что если атакующий в Growth рейдит через Hunt? Возможно ли mode=Hunt при кросс-лиговом бое?

Формат ответа:
🔴 CRITICAL: [описание]
🟡 WARNING: [описание]
🔵 INFO: [описание]
```

## 3. Claude Sonnet (Quick Sanity Check)

```
Quick review of git diff for PR #19 in surprise-arena. Focus on:

1. Are there any obvious bugs or typos in the changes?
2. Do the new imports match actual exports? (YandexPaymentVerifier, IPaymentAdapter, PurchaseResult, tryUpgradeRarity, shieldConfirmCallback, openModal)
3. Is the TypeScript correct? Any potential runtime errors from type casts?
4. Are the test assertions mathematically correct? (Check the commented calculations in DuelResolver.test.ts)
5. Any missing error handling that could crash the server?

Keep it brief — only report actual problems.
```
