# Активный контекст

**Обновлён:** 2026-03-30

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Ветка: master (PR #20 merged, PR #21 ожидает merge)
- Фаза: **Sprint 5 complete — ручное тестирование завершено**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Деплой

- VPS: 72.56.235.153 (Ubuntu 22.04, 2 ГБ RAM)
- Домены: surprise-arena.overmobile.space, surprise-arena.u2game.space

## Sprint 5 (PR #20, merged) + Sprint 5.1 (PR #21)

### PR #20 (merged): VIP/Premium + Rewarded video + багфиксы
- VIP/Premium gain multiplier (×1.5, additive с comeback)
- Rewarded video UI + daily counter
- Manual testing fixes (rarity position, guest JWT, shield, leaderboard)
- UX: shelter confirm, "Coming soon", profile badges
- GDD v1.0.2

### PR #21: Manual testing round 2
- Shelter exploit fix (unconditional stopHide)
- Rewarded ads daily limit fix (DATE comparison)
- Hunt matchmaker: exclude threshold targets (gain=0)
- VIP upgrade chance 15% → 20%
- UI polish (button text, icons)

## Открытые issues (17)

### P2 (7):
- 5u7: кнопка «Войти» в профиле гостя
- n40: defender incoming reactive flow
- pzh: server-side consume + reconcile
- yrg: время действия VIP/Premium/Comeback в профиле
- ujl: hide/buy 500 → 400 (fixed in PR #21)
- dy1: UX укрытия — показывать статус вместо ошибки
- udn: в журнале показывать фигурку при поражении

### P3 (8):
- 1sm: collection mobile width (Galaxy S25)
- 452, 4c1, 70z, 85n, 9xk, wfq
- mcn: Date-нормализация helper
- pwn: regression-тесты для shelter/ads/matchmaker

### P4 (1):
- n90: PlatformAdapter notify-методы
