// Экран укрытия — Арена Сюрпризов (TZ-Screens 3.13)
// Покупка времени в укрытии, отображение таймера, досрочный выход

import { useEffect, useCallback, useRef } from 'preact/hooks'
import { signal } from '@preact/signals'
import { injectStyles } from '../utils/injectStyles'
import {
  popScreen,
  profileData,
  isLoading,
  errorMessage,
} from '../signals/gameState'
import { metaClient } from '../../api/metaClient'

// ---------------------------------------------------------------------------
// Локальные сигналы
// ---------------------------------------------------------------------------

/** Выбранное количество часов для покупки */
const selectedHours = signal(2)

/** Принудительное обновление таймера */
const timerTick = signal(0)

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'hide-screen-styles'

const styles = `
  .hide-screen {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0e17 0%, #111827 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 16px;
    box-sizing: border-box;
  }

  .hide-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 24px;
  }

  .hide-back-btn {
    background: none;
    border: none;
    color: #60a5fa;
    font-size: 16px;
    cursor: pointer;
    padding: 8px;
  }

  .hide-title {
    font-size: 20px;
    font-weight: 700;
  }

  .hide-status {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    padding: 20px;
    text-align: center;
    margin-bottom: 20px;
  }

  .hide-status-icon {
    font-size: 48px;
    margin-bottom: 8px;
  }

  .hide-status-text {
    font-size: 16px;
    font-weight: 600;
    margin-bottom: 4px;
  }

  .hide-status-timer {
    font-size: 28px;
    font-weight: 800;
    color: #60a5fa;
    margin-bottom: 4px;
  }

  .hide-status-hint {
    font-size: 12px;
    color: #6b7280;
  }

  .hide-hours-selector {
    display: flex;
    gap: 8px;
    justify-content: center;
    margin-bottom: 20px;
  }

  .hide-hours-btn {
    padding: 10px 16px;
    border: 2px solid rgba(255, 255, 255, 0.15);
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.05);
    color: #e6f3ff;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    transition: border-color 150ms, background 150ms;
  }

  .hide-hours-btn:hover {
    background: rgba(255, 255, 255, 0.08);
  }

  .hide-hours-btn.selected {
    border-color: #60a5fa;
    background: rgba(96, 165, 250, 0.15);
  }

  .hide-hours-btn:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }

  .hide-cost-info {
    text-align: center;
    margin-bottom: 20px;
  }

  .hide-cost-label {
    font-size: 14px;
    color: #94a3b8;
    margin-bottom: 4px;
  }

  .hide-cost-value {
    font-size: 20px;
    font-weight: 700;
    color: #fbbf24;
  }

  .hide-buy-btn {
    padding: 14px 20px;
    border: none;
    border-radius: 12px;
    background: linear-gradient(135deg, #2563eb, #3b82f6);
    color: #fff;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    width: 100%;
    margin-bottom: 12px;
    transition: opacity 150ms, transform 100ms;
  }

  .hide-buy-btn:active {
    transform: scale(0.97);
  }

  .hide-buy-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    transform: none;
  }

  .hide-exit-btn {
    padding: 14px 20px;
    border: 1px solid rgba(239, 68, 68, 0.4);
    border-radius: 12px;
    background: rgba(239, 68, 68, 0.1);
    color: #fca5a5;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    width: 100%;
    margin-bottom: 12px;
    transition: opacity 150ms, transform 100ms;
  }

  .hide-exit-btn:active {
    transform: scale(0.97);
  }

  .hide-exit-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    transform: none;
  }

  .hide-cooldown-banner {
    background: rgba(251, 146, 60, 0.15);
    border: 1px solid rgba(251, 146, 60, 0.3);
    border-radius: 8px;
    padding: 12px;
    text-align: center;
    font-size: 13px;
    color: #fb923c;
    font-weight: 600;
    margin-bottom: 16px;
  }

  .hide-error {
    background: rgba(220, 38, 38, 0.2);
    border: 1px solid rgba(220, 38, 38, 0.5);
    border-radius: 8px;
    padding: 12px;
    margin-bottom: 12px;
    color: #fca5a5;
    font-size: 13px;
  }

  .hide-hint {
    font-size: 12px;
    color: #6b7280;
    text-align: center;
    line-height: 1.4;
  }
`

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

/** Стоимость укрытия: 1 билет за каждые 2 часа */
function calcCost(hours: number): number {
  return Math.ceil(hours / 2)
}

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function HideScreen() {
  const timerRef = useRef<number>(0)

  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Таймер обновления
  useEffect(() => {
    timerRef.current = window.setInterval(() => {
      timerTick.value = timerTick.value + 1
    }, 1000)
    return () => window.clearInterval(timerRef.current)
  }, [])

  // Обработчик «Назад»
  const handleBack = useCallback(() => {
    popScreen()
  }, [])

  // Обработчик выбора часов
  const handleSelectHours = useCallback((hours: number) => {
    selectedHours.value = hours
  }, [])

  // Обработчик покупки укрытия
  const handleBuy = useCallback(async () => {
    if (isLoading.value) return
    isLoading.value = true
    errorMessage.value = null
    try {
      await metaClient.buyHide(selectedHours.value)
      // Обновляем данные профиля
      const bootstrap = await metaClient.bootstrap()
      profileData.value = bootstrap
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Ошибка покупки укрытия'
    } finally {
      isLoading.value = false
    }
  }, [])

  // Обработчик досрочного выхода
  const handleExit = useCallback(async () => {
    if (isLoading.value) return
    isLoading.value = true
    errorMessage.value = null
    try {
      await metaClient.stopHide()
      // Обновляем данные профиля
      const bootstrap = await metaClient.bootstrap()
      profileData.value = bootstrap
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Ошибка выхода из укрытия'
    } finally {
      isLoading.value = false
    }
  }, [])

  // Для корректного обновления таймера читаем timerTick
  void timerTick.value
  const loading = isLoading.value
  const error = errorMessage.value
  const profile = profileData.value?.profile
  const tickets = profileData.value?.tickets
  const isHidden = profile?.isHidden ?? false

  const hours = selectedHours.value
  const cost = calcCost(hours)
  const hasTickets = (tickets?.count ?? 0) >= cost
  const hourOptions = [2, 4, 6, 8]

  return (
    <div class="hide-screen">
      {/* Заголовок */}
      <div class="hide-header">
        <button class="hide-back-btn" onClick={handleBack}>
          ← Назад
        </button>
        <div class="hide-title">Укрытие</div>
      </div>

      {/* Ошибка */}
      {error && (
        <div class="hide-error">{error}</div>
      )}

      {/* Статус укрытия */}
      <div class="hide-status">
        <div class="hide-status-icon">
          {isHidden ? '💤' : '🏠'}
        </div>
        <div class="hide-status-text">
          {isHidden ? 'Вы в укрытии' : 'Вы не защищены'}
        </div>
        {isHidden && (
          <div class="hide-status-hint">
            Охота и рейд недоступны, пока вы в укрытии
          </div>
        )}
      </div>

      {/* Если не в укрытии — блок покупки */}
      {!isHidden && (
        <>
          {/* Выбор длительности */}
          <div class="hide-hours-selector">
            {hourOptions.map((h) => (
              <button
                key={h}
                class={`hide-hours-btn ${hours === h ? 'selected' : ''}`}
                onClick={() => handleSelectHours(h)}
                disabled={loading}
              >
                {h} ч
              </button>
            ))}
          </div>

          {/* Стоимость */}
          <div class="hide-cost-info">
            <div class="hide-cost-label">Стоимость</div>
            <div class="hide-cost-value">{cost} 🎫</div>
          </div>

          {/* Кнопка покупки */}
          <button
            class="hide-buy-btn"
            disabled={!hasTickets || loading}
            onClick={handleBuy}
          >
            Спрятаться на {hours} ч
          </button>

          {!hasTickets && (
            <div class="hide-hint">Недостаточно билетов</div>
          )}
        </>
      )}

      {/* Если в укрытии — кнопка выхода */}
      {isHidden && (
        <>
          <button
            class="hide-exit-btn"
            disabled={loading}
            onClick={handleExit}
          >
            Выйти досрочно
          </button>
          <div class="hide-hint">
            Билеты за укрытие не возвращаются при досрочном выходе
          </div>
        </>
      )}
    </div>
  )
}
