# Активный контекст

**Обновлён:** 2026-03-28

## Текущее состояние

- Проект: Surprise Arena v0.1.0
- Ветка: master (всё смержено)
- Фаза: **Sprint 3.2 + 3.3 завершены. Плейтест-фиксы применены.**
- Дедлайн: 12.04.2026 | Build lock: 05.04.2026

## Sprint 3.2 (PR #8–#13) — 6 PR

- [x] g9b: Server-authority shop catalog + SKU alignment + typed error codes
- [x] n0d: myPosition из LeaderboardService в bootstrap (Promise.all)
- [x] kfj: opponent_name в battle log
- [x] ynh: Кнопка "Укрытие" на MainScreen
- [x] 073: Collection endpoint + figurine display + ui/utils/figurines.ts
- [x] xu6: Leaderboard raid flags (isHidden, isShielded, isSelf)

## Sprint 3.3 (PR #14–#15) — 2 PR

- [x] 8sd: CollectionService safe Date parse (isNaN guard)
- [x] 2o1: ShopScreen error state при сбое каталога
- [x] 4by: calcDefendHold для целей в Surprise league + balanceHints в bootstrap
- [x] yh3: Иконки 🎫/💎 на MainScreen
- [x] fq0: Per-pair cooldown badge в leaderboard (bulk query из runtimeConfig)
- [x] ng3+cvx: Floating player badge (sticky top/bottom, scroll throttle)
- [x] 3gn: Подсказка о фигурке при поражении (breakRarity по позиции)
- [x] 83b: Кнопка "Отомстить" в журнале (только canRevenge)
- [x] 8zn: Детализация ежечасного приза в журнале
- [x] ygo: crypto.randomUUID fallback для Яндекс webview
- [x] 92j: Collection 404 — resolved перезапуском

## Также смержено

- sprint-3.2/bugfix-investigation: uuid fallback + dev/seed-leaderboard endpoint

## Открытые issues

| P | Issue | Описание |
|---|-------|----------|
| P3 | `5o1` | Премиум и VIP не реализованы (UI есть, эффекта нет) |

## Deferred (post-release 12.04)

7 issues: cek, do8, n07, 1eg, eaw, grj, o7t
