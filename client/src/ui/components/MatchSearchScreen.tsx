// Экран поиска соперника — Арена Сюрпризов (TZ-Screens 3.5a)
// Промежуточный экран во время подбора цели матчмейкером

import { useEffect, useCallback } from 'preact/hooks'
import { signal } from '@preact/signals'
import { injectStyles } from '../utils/injectStyles'
import {
  navigateTo,
  isLoading,
} from '../signals/gameState'
import { metaClient } from '../../api/metaClient'
import { connect } from '../../services/DuelClient'

// ---------------------------------------------------------------------------
// Локальные сигналы
// ---------------------------------------------------------------------------

/** Текст анимации точек */
const dotsCount = signal(0)

/** Ошибка поиска */
const searchError = signal<string | null>(null)

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'match-search-styles'

const styles = `
  .match-search-screen {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0e17 0%, #111827 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    align-items: center;
    justify-content: center;
    padding: 32px 16px;
    box-sizing: border-box;
  }

  .match-search-spinner {
    font-size: 64px;
    margin-bottom: 24px;
    animation: matchSearchSpin 2s linear infinite;
  }

  @keyframes matchSearchSpin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }

  .match-search-text {
    font-size: 20px;
    font-weight: 700;
    text-align: center;
    margin-bottom: 8px;
  }

  .match-search-hint {
    font-size: 14px;
    color: #6b7280;
    text-align: center;
    margin-bottom: 32px;
  }

  .match-search-cancel-btn {
    padding: 14px 40px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.05);
    color: #94a3b8;
    font-size: 16px;
    font-weight: 600;
    cursor: pointer;
    transition: opacity 150ms, transform 100ms;
  }

  .match-search-cancel-btn:active {
    transform: scale(0.97);
  }

  .match-search-error {
    background: rgba(220, 38, 38, 0.2);
    border: 1px solid rgba(220, 38, 38, 0.5);
    border-radius: 12px;
    padding: 20px;
    margin-bottom: 24px;
    color: #fca5a5;
    font-size: 14px;
    text-align: center;
    max-width: 300px;
  }

  .match-search-retry-btn {
    padding: 14px 40px;
    border: none;
    border-radius: 12px;
    background: linear-gradient(135deg, #2563eb, #3b82f6);
    color: #fff;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    margin-bottom: 12px;
    transition: opacity 150ms, transform 100ms;
  }

  .match-search-retry-btn:active {
    transform: scale(0.97);
  }

  .match-search-back-btn {
    padding: 12px 40px;
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 12px;
    background: transparent;
    color: #6b7280;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: opacity 150ms;
  }
`

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function MatchSearchScreen() {
  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Анимация точек
  useEffect(() => {
    const interval = window.setInterval(() => {
      dotsCount.value = (dotsCount.value + 1) % 4
    }, 500)
    return () => window.clearInterval(interval)
  }, [])

  // Запускаем поиск при монтировании
  useEffect(() => {
    let cancelled = false

    async function startSearch() {
      searchError.value = null
      isLoading.value = true
      try {
        const response = await metaClient.startHunt()
        if (cancelled) return
        await connect(response.roomId, response.sessionId, response.processId)
        if (cancelled) return
        navigateTo('battle-attacker')
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Ошибка поиска соперника'
          searchError.value = msg
        }
      } finally {
        if (!cancelled) {
          isLoading.value = false
        }
      }
    }

    startSearch()
    return () => { cancelled = true }
  }, [])

  // Обработчик отмены
  const handleCancel = useCallback(() => {
    navigateTo('main')
  }, [])

  // Обработчик возврата на главный экран после ошибки
  const handleBack = useCallback(() => {
    searchError.value = null
    navigateTo('main')
  }, [])

  const dots = '.'.repeat(dotsCount.value)
  const error = searchError.value

  // Состояние ошибки
  if (error) {
    return (
      <div class="match-search-screen">
        <div class="match-search-error">{error}</div>
        <button class="match-search-back-btn" onClick={handleBack}>
          ← На главный экран
        </button>
      </div>
    )
  }

  // Состояние поиска
  return (
    <div class="match-search-screen">
      <div class="match-search-spinner">⚔</div>
      <div class="match-search-text">
        Поиск соперника{dots}
      </div>
      <div class="match-search-hint">
        Подбираем подходящую цель
      </div>
      <button class="match-search-cancel-btn" onClick={handleCancel}>
        Отмена
      </button>
    </div>
  )
}
