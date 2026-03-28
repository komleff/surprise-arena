// Экран результата боя — Арена Сюрпризов (TZ-Screens 3.9)
// Отображает исход боя: победа, поражение, разбивание, побег

import { useEffect, useCallback } from 'preact/hooks'
import { BattleOutcome } from '@surprise-arena/shared'
import { injectStyles } from '../utils/injectStyles'
import { navigateTo, profileData } from '../signals/gameState'
import { duelResult, disconnect } from '../../services/DuelClient'
import { metaClient } from '../../api/metaClient'
import { RARITY_EMOJI, RARITY_COLORS, getFigurineName } from './CollectionScreen'

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'battle-result-styles'

const styles = `
  .battle-result {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0e17 0%, #111827 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 32px 16px;
    box-sizing: border-box;
    align-items: center;
    justify-content: center;
  }

  .result-outcome {
    font-size: 24px;
    font-weight: 800;
    text-align: center;
    margin-bottom: 16px;
    text-transform: uppercase;
  }

  .result-outcome.win {
    color: #22c55e;
  }

  .result-outcome.lose {
    color: #ef4444;
  }

  .result-outcome.flee {
    color: #94a3b8;
  }

  .result-outcome.break {
    color: #f59e0b;
  }

  .result-weight-change {
    font-size: 32px;
    font-weight: 700;
    text-align: center;
    margin-bottom: 8px;
  }

  .result-weight-change.positive {
    color: #22c55e;
  }

  .result-weight-change.negative {
    color: #ef4444;
  }

  .result-weight-detail {
    font-size: 14px;
    color: #94a3b8;
    text-align: center;
    margin-bottom: 24px;
  }

  .result-opponent {
    font-size: 14px;
    color: #6b7280;
    text-align: center;
    margin-bottom: 24px;
  }

  .result-figurine {
    background: linear-gradient(135deg, rgba(251, 191, 36, 0.15), rgba(251, 191, 36, 0.05));
    border: 1px solid rgba(251, 191, 36, 0.3);
    border-radius: 16px;
    padding: 20px;
    text-align: center;
    margin-bottom: 24px;
    width: 100%;
    max-width: 300px;
  }

  .figurine-title {
    font-size: 16px;
    font-weight: 700;
    color: #fbbf24;
    margin-bottom: 8px;
  }

  .figurine-rarity {
    font-size: 14px;
    color: #f59e0b;
    text-transform: uppercase;
  }

  .result-actions {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
    max-width: 300px;
    margin-top: 16px;
  }

  .result-btn {
    padding: 14px 20px;
    border: none;
    border-radius: 12px;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    text-align: center;
    transition: opacity 150ms, transform 100ms;
  }

  .result-btn:active {
    transform: scale(0.97);
  }

  .result-btn-continue {
    background: linear-gradient(135deg, #2563eb, #3b82f6);
    color: #fff;
  }

  .result-btn-revenge {
    background: linear-gradient(135deg, #7c3aed, #8b5cf6);
    color: #fff;
  }

  .result-break-anim {
    font-size: 48px;
    margin-bottom: 16px;
    animation: breakShake 500ms ease-out;
  }

  @keyframes breakShake {
    0%, 100% { transform: rotate(0); }
    20% { transform: rotate(-10deg); }
    40% { transform: rotate(10deg); }
    60% { transform: rotate(-5deg); }
    80% { transform: rotate(5deg); }
  }

  .result-comeback-info {
    background: rgba(251, 146, 60, 0.15);
    border: 1px solid rgba(251, 146, 60, 0.3);
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 13px;
    color: #fb923c;
    text-align: center;
    margin-bottom: 16px;
    width: 100%;
    max-width: 300px;
  }
`

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

/** Форматирование массы */
function formatWeight(grams: number): string {
  const g = Math.round(grams)
  if (g >= 1000) {
    return `${(g / 1000).toFixed(1)} кг`
  }
  return `${g} г`
}

/** Текст исхода и CSS-класс с учётом стороны игрока */
function getOutcomeDisplay(outcome: BattleOutcome, isAttacker: boolean): { text: string; cssClass: string } {
  switch (outcome) {
    case BattleOutcome.AttackerWin:
      return isAttacker
        ? { text: 'Победа! Вы забрали массу!', cssClass: 'win' }
        : { text: 'Поражение. Противник забрал вашу массу', cssClass: 'lose' }
    case BattleOutcome.AttackerLose:
      return isAttacker
        ? { text: 'Поражение', cssClass: 'lose' }
        : { text: 'Вы отбились!', cssClass: 'win' }
    case BattleOutcome.AttackerBreak:
      return isAttacker
        ? { text: '💥 ВАШЕ ЯЙЦО РАЗБИЛОСЬ!', cssClass: 'break' }
        : { text: 'Яйцо противника разбилось!', cssClass: 'win' }
    case BattleOutcome.DefenderWin:
      return isAttacker
        ? { text: 'Защитник оказался сильнее', cssClass: 'lose' }
        : { text: 'Вы победили!', cssClass: 'win' }
    case BattleOutcome.DefenderLose:
      return isAttacker
        ? { text: 'Победа!', cssClass: 'win' }
        : { text: 'Поражение', cssClass: 'lose' }
    case BattleOutcome.DefenderBreak:
      return isAttacker
        ? { text: 'Яйцо противника разбилось!', cssClass: 'win' }
        : { text: '💥 ВАШЕ ЯЙЦО РАЗБИЛОСЬ!', cssClass: 'break' }
    case BattleOutcome.DefendHold:
      return isAttacker
        ? { text: 'Противник удержал позицию', cssClass: 'lose' }
        : { text: 'Вы удержали позицию!', cssClass: 'win' }
    case BattleOutcome.DefendLose:
      return isAttacker
        ? { text: 'Победа! Вы пробили защиту!', cssClass: 'win' }
        : { text: 'Защита не выдержала', cssClass: 'lose' }
    case BattleOutcome.FleeSuccess:
      return isAttacker
        ? { text: 'Вы отступили', cssClass: 'flee' }
        : { text: 'Противник сбежал', cssClass: 'neutral' }
    case BattleOutcome.FleeIntercept:
      return isAttacker
        ? { text: 'Вас перехватили!', cssClass: 'lose' }
        : { text: 'Вы перехватили беглеца!', cssClass: 'win' }
    default:
      return { text: 'Бой завершён', cssClass: '' }
  }
}

/** Revenge убран с экрана результата боя — доступен только в журнале (0yd) */

/** Определить, было ли разбивание */
function isBreakOutcome(outcome: BattleOutcome): boolean {
  return (
    outcome === BattleOutcome.AttackerBreak ||
    outcome === BattleOutcome.DefenderBreak
  )
}

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function BattleResultScreen() {
  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  const result = duelResult.value

  // Обработчик «Продолжить» — обновляем данные и возвращаемся на главный экран
  const handleContinue = useCallback(async () => {
    disconnect()
    try {
      const bootstrap = await metaClient.bootstrap()
      profileData.value = bootstrap
    } catch {
      // Ошибка обновления — не блокируем навигацию
    }
    navigateTo('main')
  }, [])

  // Нет результата — экран ожидания
  if (!result) {
    return (
      <div class="battle-result">
        <div class="result-outcome">Загрузка результата...</div>
      </div>
    )
  }

  // Определяем, кто мы — нападающий или защищающийся
  const myProfile = profileData.value?.profile
  const isAttacker = myProfile ? result.attacker.id === myProfile.id : true

  const outcome = getOutcomeDisplay(result.outcomeType, isAttacker)
  const isBreak = isBreakOutcome(result.outcomeType)
  const myData = isAttacker ? result.attacker : result.defender
  const opponentData = isAttacker ? result.defender : result.attacker

  const weightBefore = myData.weight
  const weightAfter = myData.weight + myData.weightDelta
  const deltaSign = myData.weightDelta >= 0 ? '+' : '-'

  // Разбивание МОЕГО яйца (ТЗ варианты 3, 10)
  const myBreak = (result.outcomeType === BattleOutcome.AttackerBreak && isAttacker) ||
    (result.outcomeType === BattleOutcome.DefenderBreak && !isAttacker)

  return (
    <div class="battle-result">
      {/* Анимация разбивания */}
      {isBreak && (
        <div class="result-break-anim">💥</div>
      )}

      {/* Текст исхода */}
      <div class={`result-outcome ${outcome.cssClass}`}>
        {outcome.text}
      </div>

      {myBreak ? (
        <>
          {/* Разбивание: сообщение по ТЗ (варианты 3, 10) */}
          <div class="result-weight-detail">
            Вы выбрали {isAttacker ? 'атаку' : 'встречную атаку'} и проиграли.
            Новое яйцо: {formatWeight(weightAfter)}.
          </div>

          {/* Карточка фигурки */}
          {result.figurine && (
            <div
              class="result-figurine"
              style={{ borderColor: RARITY_COLORS[result.figurine.rarity] ?? '#f59e0b' }}
            >
              <div class="figurine-title">
                {RARITY_EMOJI[result.figurine.rarity] ?? '⭐'} Новая фигурка!
              </div>
              <div class="figurine-rarity" style={{ color: RARITY_COLORS[result.figurine.rarity] ?? '#f59e0b' }}>
                {getFigurineName(result.figurine.figurineId)}
              </div>
            </div>
          )}

          {/* Камбэк-бонус */}
          <div class="result-comeback-info">
            🔥 ×2 к награде на 5 побед в течение 30 минут
          </div>
        </>
      ) : (
        <>
          {/* Изменение массы */}
          <div class={`result-weight-change ${myData.weightDelta >= 0 ? 'positive' : 'negative'}`}>
            {deltaSign}{formatWeight(Math.abs(myData.weightDelta))}
          </div>

          {/* Масса до → после */}
          <div class="result-weight-detail">
            {formatWeight(weightBefore)} → {formatWeight(weightAfter)}
          </div>

          {/* Подсказка при нулевой награде (ТЗ вариант 1: порог удержания) */}
          {myData.weightDelta === 0 && outcome.cssClass === 'win' && (
            <div class="result-weight-detail" style={{ color: '#fb923c' }}>
              Цель на дне лиги: 300 г
            </div>
          )}
        </>
      )}

      {/* Противник */}
      <div class="result-opponent">
        Противник: {opponentData.displayName} выбрал {opponentData.action}
      </div>

      {/* Карточка фигурки при разбивании ПРОТИВНИКА */}
      {result.isBreak && !myBreak && result.figurine && (
        <div
          class="result-figurine"
          style={{ borderColor: RARITY_COLORS[result.figurine.rarity] ?? '#f59e0b' }}
        >
          <div class="figurine-title">
            {RARITY_EMOJI[result.figurine.rarity] ?? '⭐'} Противник потерял яйцо!
          </div>
          <div class="figurine-rarity" style={{ color: RARITY_COLORS[result.figurine.rarity] ?? '#f59e0b' }}>
            {getFigurineName(result.figurine.figurineId)}
          </div>
        </div>
      )}

      {/* Камбэк-бонус при разбивании противника — не показываем (только при своём) */}

      {/* Кнопки — revenge убран с экрана результата, доступен только в журнале (0yd) */}
      <div class="result-actions">
        <button class="result-btn result-btn-continue" onClick={handleContinue}>
          Продолжить
        </button>
      </div>
    </div>
  )
}
