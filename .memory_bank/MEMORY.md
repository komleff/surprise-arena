# Memory Index — Surprise Arena

## Текущий статус (2026-04-01)

**PR #30 (GH#25 Full Fix):** ✅ UNDER EXTERNAL REVIEW

- 62 passed tests
- Серверная валидация: fail-fast в 3 маршрутах
- UI консистентность: 4 экрана, единое правило
- Документ: [external_review_prompt_pr30.md](external_review_prompt_pr30.md)

**PR #31 (GH#26 Full Regression Test):** ✅ READY FOR INTERNAL REVIEW

- Новый регрессионный тест вместо shallow implementation
- Проверяет реальное поведение broadcast сообщений
- Верифицирует фазовые переходы (DefenderChoice → Resolving)
- 62 passed tests, build success
- Документ: [internal_review_prompt_pr31.md](internal_review_prompt_pr31.md)

## Документация

- [GH#25 & GH#26 корневые проблемы и план исправлений](gh25_gh26_remediation_plan.md) — Архитектурные проблемы в укрытии и синхронизации дуэли
- [External Review Prompt PR#30](external_review_prompt_pr30.md) — Для ревьюверов PR #30
- [Internal Review Prompt PR#31](internal_review_prompt_pr31.md) — Для внутреннего ревью PR #31
