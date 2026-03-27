// Экран результата боя — Арена Сюрпризов (TZ-Screens 3.9)
// Отображает исход боя: победа, поражение, разбивание, побег

import { useEffect, useCallback } from 'preact/hooks'
import { BattleOutcome } from '@surprise-arena/shared'
import { injectStyles } from '../utils/injectStyles'
import { navigateTo, profileData } from '../signals/gameState'
import { duelResult, disconnect } from '../../services/DuelClient'
import { metaClient } from '../../api/metaClient'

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
  if (grams >= 1000) {
    return `${(grams / 1000).toFixed(1)} кг`
  }
  return `${grams} г`
}

/** Текст исхода и CSS-класс */
function getOutcomeDisplay(outcome: BattleOutcome): { text: string; cssClass: string } {
  switch (outcome) {
    case BattleOutcome.AttackerWin:
      return { text: 'Победа!', cssClass: 'win' }
    case BattleOutcome.AttackerLose:
      return { text: 'Поражение', cssClass: 'lose' }
    case BattleOutcome.AttackerBreak:
      return { text: '💥 ЯЙЦО РАЗБИЛОСЬ!', cssClass: 'break' }
    case BattleOutcome.DefenderWin:
      return { text: 'Вы победили!', cssClass: 'win' }
    case BattleOutcome.DefenderLose:
      return { text: 'Поражение', cssClass: 'lose' }
    case BattleOutcome.DefenderBreak:
      return { text: '💥 ЯЙЦО РАЗБИЛОСЬ!', cssClass: 'break' }
    case BattleOutcome.DefendHold:
      return { text: 'Вы удержали позицию!', cssClass: 'win' }
    case BattleOutcome.DefendLose:
      return { text: 'Противник оказался сильнее', cssClass: 'lose' }
    case BattleOutcome.FleeSuccess:
      return { text: 'Вы отступили', cssClass: 'flee' }
    case BattleOutcome.FleeIntercept:
      return { text: 'Вас перехватили!', cssClass: 'lose' }
    default:
      return { text: 'Бой завершён', cssClass: '' }
  }
}

/** Определить, показывать ли кнопку «Ответный рейд» */
function canRevenge(outcome: BattleOutcome): boolean {
  // Ответный рейд доступен проигравшему защищающемуся
  return (
    outcome === BattleOutcome.DefenderLose ||
    outcome === BattleOutcome.DefendLose ||
    outcome === BattleOutcome.AttackerLose
  )
}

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

  // Обработчик «Ответный рейд»
  const handleRevenge = useCallback(async () => {
    if (!result) return
    disconnect()
    try {
      await metaClient.startRevenge(result.duelId)
    } catch {
      // Ошибка — просто переходим на главный
    }
    navigateTo('main')
  }, [result])

  // Нет результата — экран ожидания
  if (!result) {
    return (
      <div class="battle-result">
        <div class="result-outcome">Загрузка результата...</div>
      </div>
    )
  }

  const outcome = getOutcomeDisplay(result.outcomeType)
  const isBreak = isBreakOutcome(result.outcomeType)

  // Определяем, кто мы — нападающий или защищающийся
  const myProfile = profileData.value?.profile
  const isAttacker = myProfile ? result.attacker.id === myProfile.id : true
  const myData = isAttacker ? result.attacker : result.defender
  const opponentData = isAttacker ? result.defender : result.attacker

  const weightBefore = myData.weight
  const weightAfter = myData.weight + myData.weightDelta
  const deltaSign = myData.weightDelta >= 0 ? '+' : ''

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

      {/* Изменение массы */}
      <div class={`result-weight-change ${myData.weightDelta >= 0 ? 'positive' : 'negative'}`}>
        {deltaSign}{formatWeight(Math.abs(myData.weightDelta))}
      </div>

      {/* Масса до → после */}
      <div class="result-weight-detail">
        {formatWeight(weightBefore)} → {formatWeight(weightAfter)}
      </div>

      {/* Противник */}
      <div class="result-opponent">
        Противник: {opponentData.displayName} выбрал {opponentData.action}
      </div>

      {/* Карточка фигурки при разбивании */}
      {result.isBreak && result.figurine && (
        <div class="result-figurine">
          <div class="figurine-title">Новая фигурка!</div>
          <div class="figurine-rarity">{result.figurine.rarity}</div>
        </div>
      )}

      {/* Информация о камбэке при разбивании */}
      {isBreak && (
        <div class="result-comeback-info">
          🔥 x2 к награде на 5 побед в течение 30 минут
        </div>
      )}

      {/* Кнопки */}
      <div class="result-actions">
        {canRevenge(result.outcomeType) && (
          <button class="result-btn result-btn-revenge" onClick={handleRevenge}>
            ⚔ Ответный рейд
          </button>
        )}
        <button class="result-btn result-btn-continue" onClick={handleContinue}>
          Продолжить
        </button>
      </div>
    </div>
  )
}
