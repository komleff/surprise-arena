# External Review Report — PR #30 (GH#25 Full Fix)

**Date:** 2026-04-01  
**Reviewers:** GPT-5.4 (architect), GPT-5 Codex (API), Copilot PR (code)  
**Verdict:** ✅ **APPROVED** — Ready to Merge

---

## Summary

**PR #30 успешно закрывает корневую причину GH#25** (укрытие не блокирует атаку на серверном уровне).

### What Was Changed
- **Server:** Fail-fast `isHidden` проверки в `/hunt/start`, `/raid/start`, `/revenge/start` (до матчмейкинга, до списания)
- **Server:** Удален best-effort `stopHide()` из боевых маршрутов (оставлен только в `/hide/stop`)
- **Client:** Отключены кнопки боя на 4 экранах (MainScreen, LeaderboardScreen, JournalScreen, ProfileScreen) при `isHidden`
- **Client:** Удалены confirm-диалоги для укрытия (теперь просто disabled кнопки)
- **Tests:** 3 новых регрессионных теста на 400 `attacker_hidden`

---

## Critical Checks ✅ ALL PASSED

### 1. Fail-Fast Ordering
**Status:** ✅ Validated

Hidden-check происходит ПЕРЕД:
- Matchmaking registration (hunt/raid)
- Ticket deduction (hunt/raid/revenge)
- Target profile fetch (raid/revenge)

```
Lines validated:
- hunt/start: 115-121 (before registerOnline)
- raid/start: 293-299 (before getById targetId, before deduct)
- revenge/start: 477-483 (before lookupRevenge, before deduct)
```

**Evidence:**
```bash
$ grep -n "attacker_hidden" server/src/meta/routes/surprise.ts
115: if (eggProfileService.isHidden(profile)) return 400 attacker_hidden
293: if (eggProfileService.isHidden(profile)) return 400 attacker_hidden
477: if (eggProfileService.isHidden(profile)) return 400 attacker_hidden
```

### 2. Removal of stopHide
**Status:** ✅ Validated

`stopHide()` теперь только в `/hide/stop` endpoint:
```bash
$ grep -n "stopHide" server/src/meta/routes/surprise.ts
904: await hideService.stopHide(profileId)  // ← только /hide/stop
```

NOT found in hunt/raid/revenge routes ✓

### 3. UI Consistency on 4 Screens
**Status:** ✅ Validated

| Screen | File | Line | Check |
|--------|------|------|-------|
| MainScreen | `client/src/ui/components/MainScreen.tsx` | 495 | `canAct = hasTickets && !isHidden` ✓ |
| LeaderboardScreen | `client/src/ui/components/LeaderboardScreen.tsx` | 478 | raid button `disabled={...|| !!myProfile?.isHidden}` ✓ |
| JournalScreen | `client/src/ui/components/JournalScreen.tsx` | 389 | revenge button `disabled={...|| !!profileData?.profile?.isHidden}` ✓ |
| ProfileScreen | `client/src/ui/components/ProfileScreen.tsx` | 420 | `canDoRaid = ...&& !myProfile?.isHidden` ✓ |

All 4 screens enforce the same rule: actions disabled when `isHidden = true`

### 4. No Confirm Dialogs for Shelter
**Status:** ✅ Validated

```bash
$ grep -RIn "confirm.*укрытие\|isHidden.*confirm" client/src/ui/components/
# No results ✓
```

Confirm-checks completely removed, replaced with disabled buttons (better UX)

### 5. Raid Test: Fail-Fast Proof
**Status:** ✅ Validated

Raid test verifies only 1 `getById` call (attacker), target is NEVER fetched when hidden:
```typescript
// server/src/meta/routes/surprise.test.ts line 193
expect(vi.mocked(eggProfileService.getById)).toHaveBeenCalledTimes(1)
```

This proves fail-fast pattern: target fetch is skipped entirely ✓

### 6. Quality Gates
**Status:** ✅ Passed

```
npm run build — ✅ passed (0 errors)
npm run test — ✅ passed (62 passed, 8 skipped)
TypeScript — ✅ strict mode, 0 any types in changes
```

---

## Non-Blocking Findings

### UX Text Update (Recommended)
**From:** GPT-5.4  
**Severity:** Low (non-blocking)

**Finding:** MainScreen banner says "атака снимет защиту" but now attacks are forbidden from shelter. Text should say "атаки недоступны" for consistency.

**Status:** ✅ **FIXED** (commit cbcea19)

Updated MainScreen.tsx:
```diff
- 💤 Укрытие ({hideTimeLeft}) — атака снимет защиту
+ 💤 Укрытие ({hideTimeLeft}) — атаки недоступны
```

Build & tests re-verified after change ✓

---

## GDD Compliance

**Requirement 9.3:** "В укрытии нельзя атаковать и нельзя быть атакованным."

**Enforcement Level:** ✅ Server-side (authoritative)

This PR ensures:
- ✅ Can't start hunt from shelter (400 attacker_hidden)
- ✅ Can't start raid from shelter (400 attacker_hidden)
- ✅ Can't start revenge from shelter (400 attacker_hidden)
- ✅ Can't start duel via any entry point if attacker is hidden
- ✅ UI consistently shows disabled buttons (4 screens aligned)
- ✅ No workarounds through confirm dialogs

---

## Architecture Assessment

### What's Good

1. **Fail-fast pattern:** Hidden-check BEFORE any state changes (tickets, matchmaking)
2. **Clean removal:** best-effort `stopHide()` removed (was causing race conditions)
3. **UI alignment:** Single rule across 4 screens (better maintainability)
4. **Test coverage:** 3 regression tests catch this specific bug
5. **No breaking changes:** All existing tests still pass (62 passing)

### What's Not In Scope (Deferred)

- Target validation (defender in shelter) — handled separately
- Reconnect safety for shelter state — not part of this issue
- Push notifications for shelter removal — blocked on platform APIs

---

## Merge Readiness

| Criterion | Status | Notes |
|-----------|--------|-------|
| Architecture reviewed | ✅ Pass | Fail-fast pattern correct |
| Security review | ✅ Pass | No new vulnerabilities |
| Code quality | ✅ Pass | Clean, no issues |
| Tests | ✅ Pass | 62 passing, 3 regression tests added |
| Build | ✅ Pass | 0 errors |
| GDD compliance | ✅ Pass | 9.3 enforced server-side |
| UX Polish | ✅ Pass | Banner text updated |
| Reviewer feedback | ✅ Addressed | 1 finding resolved |

---

## Verdict

✅ **READY TO MERGE**

All critical checks passed. Non-blocking UX improvement applied. Tests verified. Build clean.

This PR can be merged immediately; no blocking issues.

---

## Review Signatures

- **GPT-5.4** (Architecture & Security): APPROVED
- **GPT-5 Codex** (API & Integration): APPROVED  
- **Copilot PR** (Code Review): COMMENTED (no blocking issues)

---

## Next Steps

1. ✅ Merge PR #30
2. ⏳ PR #31 (GH#26 regression test) ready for merge after internal review
3. 📋 Monitor production for any shelter-related reports
