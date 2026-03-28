// Модальное окно подтверждения снятия щита лидера (F-14, TZ-Screens 3.3)
// Показывается перед началом охоты или рейда, если у игрока активен щит

import { signal } from '@preact/signals'
import { useEffect, useState } from 'preact/hooks'
import { closeModal, profileData } from '../signals/gameState'
import { injectStyles } from '../utils/injectStyles'

// ---------------------------------------------------------------------------
// Сигнал: колбэк подтверждения (вызывается при нажатии «Снять»)
// ---------------------------------------------------------------------------

/** Колбэк, который вызовется при подтверждении снятия щита */
export const shieldConfirmCallback = signal<(() => void) | null>(null)

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'shield-confirm-modal-styles'

const styles = `
  .shield-confirm-body {
    text-align: center;
    color: #e6f3ff;
  }

  .shield-confirm-icon {
    font-size: 48px;
    margin-bottom: 12px;
  }

  .shield-confirm-text {
    font-size: 15px;
    line-height: 1.5;
    margin-bottom: 8px;
  }

  .shield-confirm-timer {
    font-size: 18px;
    font-weight: 700;
    color: #fbbf24;
    margin-bottom: 20px;
  }

  .shield-confirm-actions {
    display: flex;
    gap: 12px;
  }

  .shield-confirm-btn {
    flex: 1;
    padding: 12px 16px;
    border: none;
    border-radius: 10px;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
    transition: opacity 150ms, transform 100ms;
  }

  .shield-confirm-btn:active {
    transform: scale(0.97);
  }

  .shield-confirm-btn-remove {
    background: linear-gradient(135deg, #dc2626, #ef4444);
    color: #fff;
  }

  .shield-confirm-btn-keep {
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.2);
    color: #94a3b8;
  }
`

// ---------------------------------------------------------------------------
// Вспомогательная функция: форматирование оставшегося времени
// ---------------------------------------------------------------------------

function formatTimeLeft(shieldUntil: string): string {
  const diff = new Date(shieldUntil).getTime() - Date.now()
  if (diff <= 0) return '00:00'
  const hours = Math.floor(diff / 3_600_000)
  const mins = Math.floor((diff % 3_600_000) / 60_000)
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function ShieldConfirmModal() {
  const shieldUntil = profileData.value?.profile.shieldUntil
  const [timeLeft, setTimeLeft] = useState(() =>
    shieldUntil ? formatTimeLeft(shieldUntil) : '00:00',
  )

  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Обновляем таймер каждую секунду
  useEffect(() => {
    if (!shieldUntil) return
    setTimeLeft(formatTimeLeft(shieldUntil))
    const id = window.setInterval(() => {
      setTimeLeft(formatTimeLeft(shieldUntil))
    }, 1000)
    return () => window.clearInterval(id)
  }, [shieldUntil])

  // Очистка колбэка при размонтировании (закрытие через backdrop)
  useEffect(() => {
    return () => { shieldConfirmCallback.value = null }
  }, [])

  // Обработчик «Снять» — вызываем колбэк и закрываем модалку
  const handleRemove = () => {
    const cb = shieldConfirmCallback.value
    shieldConfirmCallback.value = null
    closeModal()
    if (cb) cb()
  }

  // Обработчик «Оставить» — просто закрываем модалку
  const handleKeep = () => {
    shieldConfirmCallback.value = null
    closeModal()
  }

  return (
    <div class="shield-confirm-body">
      <div class="shield-confirm-icon">🛡️</div>
      <div class="shield-confirm-text">
        Снять щит?<br />
        Начало боя снимет щит.
      </div>
      <div class="shield-confirm-timer">
        Осталось: {timeLeft}
      </div>
      <div class="shield-confirm-actions">
        <button class="shield-confirm-btn shield-confirm-btn-remove" onClick={handleRemove}>
          Снять
        </button>
        <button class="shield-confirm-btn shield-confirm-btn-keep" onClick={handleKeep}>
          Оставить
        </button>
      </div>
    </div>
  )
}
