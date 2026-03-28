// Экран выбора защищающегося — Арена Сюрпризов (TZ-Screens 3.7-3.8)
// Выбор между защитой и встречной атакой с таймером обратного отсчёта

import { useEffect, useState, useCallback } from 'preact/hooks'
import { Action, League } from '@surprise-arena/shared'
import { injectStyles } from '../utils/injectStyles'
import { profileData, pushScreen } from '../signals/gameState'
import {
  targetInfo,
  timeoutMs,
  duelResult,
  sendDefenderChoice,
} from '../../services/DuelClient'

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'battle-defender-styles'

const styles = `
  .battle-defender {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a1628 0%, #0f1f3d 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 24px 16px;
    box-sizing: border-box;
  }

  .defender-title {
    text-align: center;
    font-size: 22px;
    font-weight: 800;
    color: #f59e0b;
    margin-bottom: 8px;
    text-transform: uppercase;
    letter-spacing: 2px;
  }

  .defender-timer {
    text-align: center;
    font-size: 36px;
    font-weight: 700;
    color: #fbbf24;
    margin-bottom: 24px;
    font-variant-numeric: tabular-nums;
  }

  .defender-timer.urgent {
    color: #ef4444;
    animation: defPulse 500ms infinite alternate;
  }

  @keyframes defPulse {
    from { opacity: 1; }
    to { opacity: 0.5; }
  }

  .defender-versus {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 16px;
    margin-bottom: 32px;
  }

  .defender-participant {
    text-align: center;
  }

  .defender-participant-label {
    font-size: 12px;
    color: #94a3b8;
    margin-bottom: 4px;
  }

  .defender-participant-weight {
    font-size: 20px;
    font-weight: 700;
  }

  .defender-vs-text {
    font-size: 16px;
    font-weight: 700;
    color: #6b7280;
  }

  .defender-actions {
    display: flex;
    flex-direction: column;
    gap: 16px;
    flex: 1;
  }

  .def-btn {
    padding: 16px 20px;
    border: none;
    border-radius: 14px;
    font-size: 18px;
    font-weight: 700;
    cursor: pointer;
    transition: opacity 150ms, transform 100ms;
  }

  .def-btn:active {
    transform: scale(0.97);
  }

  .def-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    transform: none;
  }

  .def-btn-defend {
    background: linear-gradient(135deg, #16a34a, #22c55e);
    color: #fff;
  }

  .def-btn-attack {
    background: linear-gradient(135deg, #dc2626, #ef4444);
    color: #fff;
  }

  .def-btn-hint {
    display: block;
    font-size: 12px;
    font-weight: 400;
    opacity: 0.8;
    margin-top: 4px;
  }

  .def-warning {
    display: block;
    font-size: 11px;
    color: #fbbf24;
    margin-top: 4px;
    font-weight: 600;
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

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function BattleDefenderScreen() {
  const [secondsLeft, setSecondsLeft] = useState(20)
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
    const check = window.setInterval(() => {
      if (duelResult.value) {
        window.clearInterval(check)
        pushScreen('battle-result')
      }
    }, 100)
    return () => window.clearInterval(check)
  }, [])

  // Обработчик защиты
  const handleDefend = useCallback(() => {
    if (chosen) return
    setChosen(true)
    sendDefenderChoice(Action.Defend)
  }, [chosen])

  // Обработчик встречной атаки
  const handleCounterAttack = useCallback(() => {
    if (chosen) return
    setChosen(true)
    sendDefenderChoice(Action.Attack)
  }, [chosen])

  const target = targetInfo.value
  const profile = profileData.value?.profile
  const isSurprise = profile?.league === League.Surprise
  const timerUrgent = secondsLeft <= 5

  return (
    <div class="battle-defender">
      <div class="defender-title">НА ВАС НАПАЛИ!</div>

      <div class={`defender-timer ${timerUrgent ? 'urgent' : ''}`}>
        {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
        {String(secondsLeft % 60).padStart(2, '0')}
      </div>

      <div class="defender-versus">
        {target && (
          <div class="defender-participant">
            <div class="defender-participant-label">ВРАГ</div>
            <div class="defender-participant-weight" style={{ color: '#ef4444' }}>
              {formatWeight(target.weight)}
            </div>
          </div>
        )}
        <div class="defender-vs-text">VS</div>
        {profile && (
          <div class="defender-participant">
            <div class="defender-participant-label">ВЫ</div>
            <div class="defender-participant-weight" style={{ color: '#60a5fa' }}>
              {formatWeight(profile.weight)}
            </div>
          </div>
        )}
      </div>

      <div class="defender-actions">
        <button
          class="def-btn def-btn-defend"
          disabled={chosen}
          onClick={handleDefend}
        >
          🛡 ЗАЩИТИТЬСЯ
          <span class="def-btn-hint">Надёжный выбор — яйцо в безопасности</span>
        </button>

        <button
          class="def-btn def-btn-attack"
          disabled={chosen}
          onClick={handleCounterAttack}
        >
          ⚔ ОТВЕТИТЬ АТАКОЙ
          <span class="def-btn-hint">Встречная атака — шанс на награду</span>
          {isSurprise && (
            <span class="def-warning">
              ⚠ Проигрыш = разбивание яйца
            </span>
          )}
        </button>
      </div>

      {chosen && (
        <div style={{
          textAlign: 'center',
          marginTop: '24px',
          fontSize: '16px',
          color: '#94a3b8',
        }}>
          Ожидание результата...
        </div>
      )}
    </div>
  )
}
