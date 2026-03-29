// Экран журнала боёв — Арена Сюрпризов (TZ-Screens 3.11)
// Список событий с карточками: бои, призы, системные уведомления

import { useEffect, useCallback } from 'preact/hooks'
import { signal } from '@preact/signals'
import type { JournalEntry } from '@surprise-arena/shared'
import { JournalEntryType } from '@surprise-arena/shared'
import { injectStyles } from '../utils/injectStyles'
import { connect } from '../../services/DuelClient'
import {
  popScreen,
  navigateTo,
  profileData,
  isLoading,
  errorMessage,
  openModal,
} from '../signals/gameState'
import { shieldConfirmCallback } from './ShieldConfirmModal'
import { metaClient } from '../../api/metaClient'

// ---------------------------------------------------------------------------
// Локальные сигналы
// ---------------------------------------------------------------------------

const journalData = signal<JournalEntry[]>([])

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'journal-screen-styles'

const styles = `
  .journal-screen {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0e17 0%, #111827 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 16px;
    box-sizing: border-box;
  }

  .journal-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
  }

  .journal-back-btn {
    background: none;
    border: none;
    color: #60a5fa;
    font-size: 16px;
    cursor: pointer;
    padding: 8px;
  }

  .journal-title {
    font-size: 20px;
    font-weight: 700;
    flex: 1;
  }

  .journal-unread-badge {
    background: #ef4444;
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    border-radius: 10px;
    padding: 2px 8px;
    min-width: 20px;
    text-align: center;
  }

  .journal-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow-y: auto;
    padding-bottom: 60px;
  }

  .journal-card {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 10px;
    padding: 12px;
    transition: background 150ms;
  }

  .journal-card.unread {
    border-color: rgba(96, 165, 250, 0.3);
    background: rgba(96, 165, 250, 0.08);
  }

  .journal-card-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 6px;
  }

  .journal-card-icon {
    font-size: 18px;
    min-width: 24px;
    text-align: center;
  }

  .journal-card-text {
    flex: 1;
    font-size: 14px;
    font-weight: 600;
  }

  .journal-card-time {
    font-size: 11px;
    color: #6b7280;
    white-space: nowrap;
  }

  .journal-card-delta {
    font-size: 14px;
    font-weight: 700;
    margin-top: 4px;
  }

  .journal-card-delta.positive {
    color: #22c55e;
  }

  .journal-card-delta.negative {
    color: #ef4444;
  }

  .journal-revenge-btn {
    margin-top: 8px;
    padding: 6px 14px;
    border: none;
    border-radius: 8px;
    background: linear-gradient(135deg, #7c3aed, #8b5cf6);
    color: #fff;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    transition: opacity 150ms, transform 100ms;
  }

  .journal-revenge-btn:active {
    transform: scale(0.97);
  }

  .journal-revenge-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    transform: none;
  }

  .journal-empty {
    text-align: center;
    padding: 40px 0;
    color: #6b7280;
    font-size: 14px;
  }

  .journal-loading {
    text-align: center;
    padding: 40px 0;
    color: #6b7280;
    font-size: 14px;
  }

  .journal-error {
    background: rgba(220, 38, 38, 0.2);
    border: 1px solid rgba(220, 38, 38, 0.5);
    border-radius: 8px;
    padding: 12px;
    margin-bottom: 12px;
    color: #fca5a5;
    font-size: 13px;
  }
`

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

/** Иконка по типу записи */
function getEntryIcon(entry: JournalEntry): string {
  switch (entry.entryType) {
    case JournalEntryType.BattleResult: {
      const delta = entry.weightDelta ?? 0
      if (delta > 0) return '⚔️'
      if (delta < 0) return '💔'
      return '🛡'
    }
    case JournalEntryType.HourlyPrize:
      return '🎁'
    case JournalEntryType.LeaderboardDropout:
      return '📉'
    case JournalEntryType.System:
      return 'ℹ️'
    default:
      return '📋'
  }
}

/** Текст записи */
function getEntryText(entry: JournalEntry): string {
  switch (entry.entryType) {
    case JournalEntryType.BattleResult: {
      const opponent = entry.opponentName ?? 'Противник'
      const delta = entry.weightDelta ?? 0
      if (delta > 0) return `Победа против ${opponent}`
      if (delta < 0) return `Поражение от ${opponent}`
      return `Бой с ${opponent} (без изменения массы)`
    }
    case JournalEntryType.HourlyPrize: {
      const prizeType = entry.meta?.prizeType as string | undefined
      const amount = entry.meta?.amount as number | undefined
      if (prizeType && amount != null) {
        if (prizeType === 'shards') return `Ежечасный приз: 💎 ${amount} осколков`
        if (prizeType === 'premium') return `Ежечасный приз: ⭐ ${amount} мин. премиума`
        return `Ежечасный приз: ${amount} ${prizeType}`
      }
      return 'Ежечасный приз'
    }
    case JournalEntryType.LeaderboardDropout:
      return 'Исключение из рейтинга'
    case JournalEntryType.System:
      return 'Системное уведомление'
    default:
      return 'Событие'
  }
}

/** Форматирование массы */
function formatWeight(grams: number): string {
  const g = Math.round(grams)
  if (Math.abs(g) >= 1000) {
    return `${(g / 1000).toFixed(1)} кг`
  }
  return `${g} г`
}

/** Форматирование времени */
function formatTime(isoString: string): string {
  const date = new Date(isoString)
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function JournalScreen() {
  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Загружаем журнал при монтировании
  useEffect(() => {
    let cancelled = false
    async function load() {
      isLoading.value = true
      errorMessage.value = null
      try {
        const entries = await metaClient.getJournal()
        if (!cancelled) {
          journalData.value = entries

          // Отмечаем непрочитанные как прочитанные
          const unreadIds = entries.filter((e) => !e.isRead).map((e) => e.id)
          if (unreadIds.length > 0) {
            await metaClient.markRead(unreadIds)
          }
        }
      } catch (err) {
        if (!cancelled) {
          errorMessage.value = err instanceof Error ? err.message : 'Ошибка загрузки журнала'
        }
      } finally {
        if (!cancelled) {
          isLoading.value = false
        }
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  // Обработчик «Назад»
  const handleBack = useCallback(() => {
    popScreen()
  }, [])

  // Запуск ответного рейда (после подтверждения щита)
  const startRevenge = useCallback(async (logEntryId: string) => {
    if (isLoading.value) return
    isLoading.value = true
    errorMessage.value = null
    try {
      const response = await metaClient.startRevenge(logEntryId)
      await connect(response.duelId, response.joinToken)
      navigateTo('battle-attacker')
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Ошибка ответного рейда'
    } finally {
      isLoading.value = false
    }
  }, [])

  // Обработчик ответного рейда с проверкой укрытия и щита
  const handleRevenge = useCallback((logEntryId: string) => {
    // Проверка укрытия
    if (profileData.value?.profile?.isHidden) {
      if (!window.confirm('Вы в укрытии. Начало боя снимет укрытие. Продолжить?')) {
        return
      }
    }
    // Проверка щита
    const shield = profileData.value?.profile.shieldUntil
    if (shield && new Date(shield).getTime() > Date.now()) {
      shieldConfirmCallback.value = () => startRevenge(logEntryId)
      openModal('shield-remove')
      return
    }
    startRevenge(logEntryId)
  }, [startRevenge])

  const entries = journalData.value
  const loading = isLoading.value
  const error = errorMessage.value
  const unreadCount = profileData.value?.unreadJournalCount ?? 0

  return (
    <div class="journal-screen">
      {/* Заголовок */}
      <div class="journal-header">
        <button class="journal-back-btn" onClick={handleBack}>
          ← Назад
        </button>
        <div class="journal-title">Журнал</div>
        {unreadCount > 0 && (
          <div class="journal-unread-badge">{unreadCount}</div>
        )}
      </div>

      {/* Ошибка */}
      {error && (
        <div class="journal-error">{error}</div>
      )}

      {/* Загрузка */}
      {loading && entries.length === 0 && (
        <div class="journal-loading">Загрузка журнала...</div>
      )}

      {/* Пустой журнал */}
      {!loading && entries.length === 0 && !error && (
        <div class="journal-empty">Пока ничего не произошло</div>
      )}

      {/* Список событий */}
      <div class="journal-list">
        {entries.map((entry) => (
          <div
            key={entry.id}
            class={`journal-card ${!entry.isRead ? 'unread' : ''}`}
          >
            <div class="journal-card-header">
              <div class="journal-card-icon">{getEntryIcon(entry)}</div>
              <div class="journal-card-text">{getEntryText(entry)}</div>
              <div class="journal-card-time">{formatTime(entry.createdAt)}</div>
            </div>

            {/* Дельта массы */}
            {entry.weightDelta != null && entry.weightDelta !== 0 && (
              <div
                class={`journal-card-delta ${entry.weightDelta > 0 ? 'positive' : 'negative'}`}
              >
                {entry.weightDelta > 0 ? '+' : ''}{formatWeight(entry.weightDelta)}
              </div>
            )}

            {/* Кнопка «Отомстить» — только для входящих проигранных боёв (серверный флаг) */}
            {entry.canRevenge && (
              <button
                class="journal-revenge-btn"
                disabled={loading}
                onClick={() => handleRevenge(entry.id)}
              >
                ⚔ Отомстить
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
