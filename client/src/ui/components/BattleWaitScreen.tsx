// Экран ожидания ответа защищающегося — Арена Сюрпризов (TZ-Screens 3.7)
// Показывается нападающему после выбора действия

import { useEffect, useState } from 'preact/hooks'
import { Action, DuelPhase } from '@surprise-arena/shared'
import { injectStyles } from '../utils/injectStyles'
import {
  pushScreen,
  navigateTo,
  errorMessage,
} from '../signals/gameState'
import {
  timeoutMs,
  duelResult,
  attackerAction,
  duelError,
  duelPhase,
} from '../../services/DuelClient'

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'battle-wait-styles'

const styles = `
  .battle-wait {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0e17 0%, #111827 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 32px 16px;
    box-sizing: border-box;
  }

  .wait-title {
    font-size: 22px;
    font-weight: 800;
    text-align: center;
    margin-bottom: 8px;
    text-transform: uppercase;
    letter-spacing: 2px;
    color: #94a3b8;
  }

  .wait-timer {
    font-size: 48px;
    font-weight: 700;
    color: #fbbf24;
    margin-bottom: 32px;
    font-variant-numeric: tabular-nums;
  }

  .wait-choice {
    font-size: 16px;
    color: #6b7280;
    margin-bottom: 8px;
  }

  .wait-choice-value {
    font-size: 18px;
    font-weight: 700;
    margin-bottom: 24px;
  }

  .wait-choice-attack {
    color: #ef4444;
  }

  .wait-choice-flee {
    color: #94a3b8;
  }

  .wait-dots {
    font-size: 24px;
    color: #6b7280;
    animation: waitDots 1.5s infinite;
  }

  @keyframes waitDots {
    0%, 20% { opacity: 0.3; }
    50% { opacity: 1; }
    80%, 100% { opacity: 0.3; }
  }

  .wait-hint {
    font-size: 13px;
    color: #4b5563;
    margin-top: 24px;
    text-align: center;
  }
`

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function BattleWaitScreen() {
  const [secondsLeft, setSecondsLeft] = useState(20)
  const serverTimeoutMs = timeoutMs.value
  const currentPhase = duelPhase.value

  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Синхронизируем локальный таймер с последним timeoutMs от сервера.
  // Это закрывает кейс, когда комната переходит из defender_wait_connect
  // в defender_choice, а клиент продолжает показывать старый отсчёт.
  useEffect(() => {
    if (serverTimeoutMs > 0) {
      setSecondsLeft(Math.ceil(serverTimeoutMs / 1000))
      return
    }

    if (
      currentPhase === DuelPhase.Resolving ||
      currentPhase === DuelPhase.Resolved ||
      currentPhase === DuelPhase.Closing
    ) {
      setSecondsLeft(0)
    }
  }, [serverTimeoutMs, currentPhase])

  // Обратный отсчёт
  useEffect(() => {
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
  }, [])

  // Поллинг результата и ошибок — не зависит от реактивности сигналов,
  // гарантированно обрабатывает любое изменение состояния боя.
  useEffect(() => {
    const check = window.setInterval(() => {
      if (duelResult.value) {
        window.clearInterval(check)
        pushScreen('battle-result')
        return
      }
      if (duelError.value) {
        window.clearInterval(check)
        errorMessage.value = duelError.value
        navigateTo('main')
      }
    }, 100)
    return () => window.clearInterval(check)
  }, [])

  const action = attackerAction.value

  // Текст выбранного действия
  const choiceText = action === Action.Attack ? '⚔ Атака' : '🏃 Отступление'
  const choiceClass = action === Action.Attack ? 'wait-choice-attack' : 'wait-choice-flee'

  return (
    <div class="battle-wait">
      <div class="wait-title">ОЖИДАНИЕ ОТВЕТА...</div>

      <div class="wait-timer">
        {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
        {String(secondsLeft % 60).padStart(2, '0')}
      </div>

      <div class="wait-choice">Ваш выбор:</div>
      <div class={`wait-choice-value ${choiceClass}`}>
        {choiceText}
      </div>

      <div class="wait-dots">...</div>

      <div class="wait-hint">
        Цель решает — ожидайте результат
      </div>
    </div>
  )
}
