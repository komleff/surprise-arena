// Экран выбора нападающего — Арена Сюрпризов (TZ-Screens 3.6)
// Выбор между атакой и побегом с таймером обратного отсчёта

import { useEffect, useState, useCallback } from 'preact/hooks'
import { Action, League, Rarity, calcLoss, calcGain, calcFleeTax, calcDefendHold } from '@surprise-arena/shared'
import { injectStyles } from '../utils/injectStyles'
import { pushScreen, profileData } from '../signals/gameState'
import { RARITY_EMOJI } from '../utils/figurines'
import {
  targetInfo,
  timeoutMs,
  duelResult,
  sendAttackerChoice,
} from '../../services/DuelClient'

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'battle-attacker-styles'

const styles = `
  .battle-attacker {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #1a0505 0%, #2d0a0a 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 24px 16px;
    box-sizing: border-box;
  }

  .battle-title {
    text-align: center;
    font-size: 22px;
    font-weight: 800;
    color: #ef4444;
    margin-bottom: 8px;
    text-transform: uppercase;
    letter-spacing: 2px;
  }

  .battle-timer {
    text-align: center;
    font-size: 36px;
    font-weight: 700;
    color: #fbbf24;
    margin-bottom: 24px;
    font-variant-numeric: tabular-nums;
  }

  .battle-timer.urgent {
    color: #ef4444;
    animation: pulse 500ms infinite alternate;
  }

  @keyframes pulse {
    from { opacity: 1; }
    to { opacity: 0.5; }
  }

  .battle-versus {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 16px;
    margin-bottom: 24px;
  }

  .battle-participant {
    text-align: center;
  }

  .battle-participant-label {
    font-size: 12px;
    color: #94a3b8;
    margin-bottom: 4px;
  }

  .battle-participant-weight {
    font-size: 20px;
    font-weight: 700;
  }

  .battle-vs-text {
    font-size: 16px;
    font-weight: 700;
    color: #6b7280;
  }

  .battle-target-name {
    text-align: center;
    font-size: 14px;
    color: #94a3b8;
    margin-bottom: 32px;
  }

  .battle-actions {
    display: flex;
    flex-direction: column;
    gap: 16px;
    flex: 1;
  }

  .battle-btn {
    padding: 16px 20px;
    border: none;
    border-radius: 14px;
    font-size: 18px;
    font-weight: 700;
    cursor: pointer;
    transition: opacity 150ms, transform 100ms;
  }

  .battle-btn:active {
    transform: scale(0.97);
  }

  .battle-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    transform: none;
  }

  .battle-btn-attack {
    background: linear-gradient(135deg, #dc2626, #ef4444);
    color: #fff;
  }

  .battle-btn-flee {
    background: linear-gradient(135deg, #4b5563, #6b7280);
    color: #e5e7eb;
  }

  .battle-btn-hint {
    display: block;
    font-size: 12px;
    font-weight: 400;
    opacity: 0.8;
    margin-top: 4px;
  }

  .comeback-hint {
    text-align: center;
    font-size: 13px;
    color: #fb923c;
    font-weight: 600;
    margin-top: 16px;
  }
`

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

/** Редкость фигурки по позиции в рейтинге (breakRarity из balance.json)
 * TODO: пороги захардкожены, вынести в bootstrap balanceHints при ребалансе */
function getRarityByPosition(position: number | null | undefined): Rarity | null {
  if (position == null) return null
  const pos = Number(position)
  if (pos <= 0 || isNaN(pos)) return null
  if (pos === 1) return Rarity.Legendary
  if (pos <= 10) return Rarity.Epic
  if (pos <= 50) return Rarity.Rare
  if (pos <= 200) return Rarity.Uncommon
  return Rarity.Common
}

/** Русское название редкости */
const RARITY_LABEL: Record<Rarity, string> = {
  [Rarity.Common]: 'обычная',
  [Rarity.Uncommon]: 'необычная',
  [Rarity.Rare]: 'редкая',
  [Rarity.Epic]: 'эпическая',
  [Rarity.Legendary]: 'легендарная',
  [Rarity.Mythic]: 'мифическая',
}

/** Форматирование массы */
function formatWeight(grams: number): string {
  const g = Math.round(grams)
  if (g >= 1000) {
    return `${(g / 1000).toFixed(1)} кг`
  }
  return `${g} г`
}

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function BattleAttackerScreen() {
  const [secondsLeft, setSecondsLeft] = useState(15)
  const [chosen, setChosen] = useState(false)

  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Инициализация таймера из сигнала сервера
  useEffect(() => {
    const ms = timeoutMs.value
    if (ms > 0) {
      setSecondsLeft(Math.ceil(ms / 1000))
    }
  }, [])

  // Обратный отсчёт
  useEffect(() => {
    if (chosen) return

    const interval = window.setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          window.clearInterval(interval)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(interval)
  }, [chosen])

  // Следим за результатом — переход на экран результата
  useEffect(() => {
    if (duelResult.value) {
      pushScreen('battle-result')
    }
  }, [])

  // Следим за результатом через polling (duelResult — сигнал)
  useEffect(() => {
    const check = window.setInterval(() => {
      if (duelResult.value) {
        window.clearInterval(check)
        pushScreen('battle-result')
      }
    }, 100)
    return () => window.clearInterval(check)
  }, [])

  // Обработчик атаки
  const handleAttack = useCallback(() => {
    if (chosen) return
    setChosen(true)
    sendAttackerChoice(Action.Attack)
    pushScreen('battle-wait')
  }, [chosen])

  // Обработчик побега
  const handleFlee = useCallback(() => {
    if (chosen) return
    setChosen(true)
    sendAttackerChoice(Action.Flee)
    pushScreen('battle-wait')
  }, [chosen])

  const target = targetInfo.value
  const timerUrgent = secondsLeft <= 5

  // Предварительный расчёт (подсказки из shared-формул, не авторитетные)
  const myWeight = profileData.value?.profile?.weight ?? 0
  const hints = profileData.value?.balanceHints
  const lossPct = hints?.lossPct ?? 0.35
  const gainRatio = hints?.gainRatio ?? 0.90
  const minW = hints?.minWeight ?? 100
  const exitThr = hints?.surpriseExitThreshold ?? 300
  // Для целей в Лиге сюрпризов используем calcDefendHold (учитывает порог выхода из лиги)
  const estimatedLoss = target
    ? target.league === League.Surprise
      ? calcDefendHold(target.weight, exitThr, lossPct, minW)
      : calcLoss(target.weight, lossPct, minW)
    : 0
  // Расчёт множителя gain: comeback + premium/VIP (GDD 7.6)
  const comebackData = profileData.value?.comeback
  const comebackBonus = (comebackData?.active && comebackData?.multiplier) ? (comebackData.multiplier - 1) : 0
  const profile = profileData.value?.profile
  const premGainBonus = hints?.premiumGainBonus ?? 0.5
  const vipGainBonus = hints?.vipGainBonus ?? 0.5
  const myLeague = profile?.league
  let premiumBonus = 0
  if (profile?.isVip) {
    premiumBonus = vipGainBonus
  } else if (profile?.isPremium && myLeague === League.Growth) {
    premiumBonus = premGainBonus
  }
  const totalMultiplier = 1 + comebackBonus + premiumBonus
  const baseGain = calcGain(estimatedLoss, gainRatio)
  const estimatedGain = totalMultiplier > 1 ? Math.round(baseGain * totalMultiplier) : baseGain
  // Подсказка "на пороге лиги" — только для Лиги сюрпризов (calcDefendHold)
  const gainIsZero = target != null && target.league === League.Surprise && estimatedGain === 0
  const fleeTax = calcFleeTax(myWeight, 0.05, minW)

  // Подсказка о фигурке при поражении (только в Лиге сюрпризов)
  const isSurprise = profileData.value?.profile?.league === League.Surprise
  const myPosition = profileData.value?.hourlyPrize?.myPosition
  const breakRarity = isSurprise ? getRarityByPosition(myPosition) : null

  return (
    <div class="battle-attacker">
      <div class="battle-title">ВЫ НАПАДАЕТЕ</div>

      <div class={`battle-timer ${timerUrgent ? 'urgent' : ''}`}>
        {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
        {String(secondsLeft % 60).padStart(2, '0')}
      </div>

      {target && (
        <>
          <div class="battle-versus">
            <div class="battle-participant">
              <div class="battle-participant-label">ВЫ</div>
              <div class="battle-participant-weight" style={{ color: '#60a5fa' }}>
                {formatWeight(myWeight)}
              </div>
            </div>
            <div class="battle-vs-text">VS</div>
            <div class="battle-participant">
              <div class="battle-participant-label">ЦЕЛЬ</div>
              <div class="battle-participant-weight" style={{ color: '#ef4444' }}>
                {formatWeight(target.weight)}
              </div>
            </div>
          </div>

          <div class="battle-target-name">
            {target.displayName}
          </div>
        </>
      )}

      <div class="battle-actions">
        <button
          class="battle-btn battle-btn-attack"
          disabled={chosen}
          onClick={handleAttack}
        >
          ⚔ АТАКОВАТЬ
          <span class="battle-btn-hint">
            Награда за победу: +{formatWeight(totalMultiplier > 1 ? baseGain : estimatedGain)}
            {totalMultiplier > 1 && ` ×${totalMultiplier}`}
            {gainIsZero && ' (Цель на пороге лиги)'}
          </span>
        </button>

        {/* Подсказка о фигурке при поражении */}
        {breakRarity && (
          <div class="battle-btn-hint" style={{ textAlign: 'center', marginTop: '4px', fontSize: '13px', color: '#fb923c' }}>
            При проигрыше: {RARITY_EMOJI[breakRarity]} {RARITY_LABEL[breakRarity]} фигурка
          </div>
        )}

        <button
          class="battle-btn battle-btn-flee"
          disabled={chosen}
          onClick={handleFlee}
        >
          🏃 ОТСТУПИТЬ
          <span class="battle-btn-hint">Налог: -{formatWeight(fleeTax)} · билеты не вернутся</span>
        </button>
      </div>
    </div>
  )
}
