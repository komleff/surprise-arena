# Промпты для внешних AI-ревьюеров — Sprint 5

## 1. Copilot / GitHub Code Review

```
Review PR #20 (sprint5/manual-testing → master) — 12 commits, 22 files, +584/-77.

Sprint 5 features:
1. VIP/Premium gain multiplier: gain × (1 + comebackBonus + premiumBonus)
   - Premium: +50% in Growth only. VIP: +50% everywhere. Stacking with comeback = ×2.5
   - applyGainBonuses() helper used in all 8 gain branches
2. Rewarded video UI: buttons on MainScreen, claimReward API, daily counter in bootstrap
3. Manual testing bugfixes: guest JWT platformType, rarity position bigint fix, shield logic, leaderboard badges
4. UX: shelter confirm on all attack paths (hunt, raid, revenge), "Coming soon" popups
5. GDD v1.0.2 documentation

Focus on:
1. SECURITY: Is applyGainBonuses() consistent across all branches? Any bypass?
2. GAME LOGIC: Premium only in Growth, VIP everywhere — correct league checks?
3. Does isBotDefender guard work for BOTH attacker-wins and defender-wins?
4. Shelter confirm present on ALL 4 attack paths?
5. Rewarded ad flow — any double-claim risk?
6. bigint/Number() fix — applied everywhere ROW_NUMBER() is used?
7. GDD accuracy vs actual code?

Report as CRITICAL / WARNING / INFO.
```

## 2. GPT-5.4 + Codex (Critical Review)

```
Ты Security + Game Logic ревьюер. PR #20 (sprint5/manual-testing → master).
22 файла, +584/-77 строк. 12 коммитов: VIP/Premium multiplier + rewarded video + багфиксы тестирования.

ЗАДАНИЕ: Найди баги, уязвимости и логические ошибки. Не хвали код — только проблемы.

ФОКУС:

1. VIP/PREMIUM GAIN (DuelResolver.ts):
   - applyGainBonuses(): правильно ли вычисляет bonusSum? Может ли быть отрицательным?
   - VIP + Premium одновременно — что произойдёт? (isPremium возвращает true для VIP)
   - Rigged matchmaking + VIP — фейковая победа с бонусом ×1.5. Инфляция массы?
   - Все 8 веток gain покрыты? Нет ли пропущенной?

2. REWARDED VIDEO (MainScreen.tsx, surprise.ts):
   - Daily limit: можно ли обойти через manipulation Date?
   - idempotencyKey: `Date.now()_random` — коллизии?
   - platformAdSignature не отправляется — production вернёт 501. Это осознанно?
   - Можно ли вызвать claimReward без реального просмотра рекламы?

3. POSITION/RARITY FIX:
   - getSurprisePosition vs getPosition — используются правильно?
   - Number() для bigint — все ROW_NUMBER() покрыты?
   - getTopPlayer + getPlayerPosition — inactivity filter + tiebreaker консистентны?

4. SHELTER UX:
   - window.confirm() vs модалка щита — консистентность UX?
   - Все 4 attack paths (hunt, raid leaderboard, raid profile, revenge) — проверить каждый
   - Серверная сторона: снимается ли укрытие при атаке? Или только щит?

Формат: 🔴/🟡/🔵
```

## 3. Claude Sonnet (Quick Sanity)

```
Quick final check of PR #20 (sprint5/manual-testing → master) diff (12 commits, 22 files).

Verify:
1. applyGainBonuses() — does it return baseGain when no bonuses active?
2. All new DuelInput fields have defaults in DuelCoordinator, DuelRoom, test helpers?
3. balance.json premium section — valid JSON?
4. shared/config.ts PremiumConfig exported and used in RuntimeConfig?
5. rewardedAds optional (?) in BootstrapResponse?
6. No TypeScript 'any' or unsafe casts introduced?
7. Test math correct for premium ×1.5 and stack ×2.5?

Only report problems. 3 sentences max per finding.
```
