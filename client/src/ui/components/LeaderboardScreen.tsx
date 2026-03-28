// Экран рейтинга — Арена Сюрпризов (TZ-Screens 3.10)
// Таблица лучших игроков с кнопками рейда

import { useEffect, useCallback } from 'preact/hooks'
import { signal } from '@preact/signals'
import type { LeaderboardEntry } from '@surprise-arena/shared'
import { League } from '@surprise-arena/shared'
import { injectStyles } from '../utils/injectStyles'
import {
  popScreen,
  navigateTo,
  pushScreen,
  profileData,
  isLoading,
  errorMessage,
  selectedProfileId,
} from '../signals/gameState'
import { metaClient } from '../../api/metaClient'
import { connect } from '../../services/DuelClient'

// ---------------------------------------------------------------------------
// Локальные сигналы
// ---------------------------------------------------------------------------

const leaderboardData = signal<LeaderboardEntry[]>([])

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'leaderboard-screen-styles'

const styles = `
  .leaderboard-screen {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0e17 0%, #111827 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 16px;
    box-sizing: border-box;
  }

  .leaderboard-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
  }

  .leaderboard-back-btn {
    background: none;
    border: none;
    color: #60a5fa;
    font-size: 16px;
    cursor: pointer;
    padding: 8px;
  }

  .leaderboard-title {
    font-size: 20px;
    font-weight: 700;
  }

  .leaderboard-hint {
    font-size: 12px;
    color: #6b7280;
    margin-bottom: 12px;
  }

  .leaderboard-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow-y: auto;
    padding-bottom: 60px;
  }

  .leaderboard-row {
    display: flex;
    align-items: center;
    gap: 12px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 10px;
    padding: 10px 12px;
    cursor: pointer;
    transition: background 150ms;
  }

  .leaderboard-row:hover {
    background: rgba(255, 255, 255, 0.08);
  }

  .leaderboard-row.is-me {
    border-color: rgba(96, 165, 250, 0.4);
    background: rgba(96, 165, 250, 0.1);
  }

  .leaderboard-position {
    font-size: 16px;
    font-weight: 700;
    color: #fbbf24;
    min-width: 32px;
    text-align: center;
  }

  .leaderboard-name {
    flex: 1;
    font-size: 14px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .leaderboard-weight {
    font-size: 14px;
    color: #94a3b8;
    min-width: 60px;
    text-align: right;
  }

  .leaderboard-league-badge {
    font-size: 14px;
    min-width: 20px;
    text-align: center;
  }

  .leaderboard-raid-btn {
    padding: 6px 12px;
    border: none;
    border-radius: 8px;
    background: linear-gradient(135deg, #7c3aed, #8b5cf6);
    color: #fff;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
    transition: opacity 150ms, transform 100ms;
  }

  .leaderboard-raid-btn:active {
    transform: scale(0.97);
  }

  .leaderboard-raid-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    transform: none;
  }

  .leaderboard-shield-badge {
    font-size: 11px;
    color: #94a3b8;
    white-space: nowrap;
    padding: 4px 8px;
    background: rgba(148, 163, 184, 0.1);
    border-radius: 6px;
  }

  .leaderboard-error {
    background: rgba(220, 38, 38, 0.2);
    border: 1px solid rgba(220, 38, 38, 0.5);
    border-radius: 8px;
    padding: 12px;
    margin-bottom: 12px;
    color: #fca5a5;
    font-size: 13px;
  }

  .leaderboard-loading {
    text-align: center;
    padding: 40px 0;
    color: #6b7280;
    font-size: 14px;
  }
`

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

/** Форматирование массы: граммы → "X,X кг" или "X г" */
function formatWeight(grams: number): string {
  const g = Math.round(grams)
  if (g >= 1000) {
    return `${(g / 1000).toFixed(1)} кг`
  }
  return `${g} г`
}

/** Значок лиги */
function leagueBadge(league: League): string {
  return league === League.Surprise ? '⭐' : '🌱'
}

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function LeaderboardScreen() {
  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Загружаем рейтинг при монтировании
  useEffect(() => {
    let cancelled = false
    async function load() {
      isLoading.value = true
      errorMessage.value = null
      try {
        const entries = await metaClient.getLeaderboard()
        if (!cancelled) {
          leaderboardData.value = entries
        }
      } catch (err) {
        if (!cancelled) {
          errorMessage.value = err instanceof Error ? err.message : 'Ошибка загрузки рейтинга'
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

  // Обработчик рейда
  const handleRaid = useCallback(async (targetId: string) => {
    if (isLoading.value) return
    isLoading.value = true
    errorMessage.value = null
    try {
      const response = await metaClient.startRaid(targetId)
      await connect(response.duelId, response.joinToken)
      navigateTo('battle-attacker')
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Ошибка запуска рейда'
    } finally {
      isLoading.value = false
    }
  }, [])

  // Обработчик перехода к профилю
  const handleProfileClick = useCallback((id: string) => {
    selectedProfileId.value = id
    pushScreen('profile-other')
  }, [])

  const entries = leaderboardData.value
  const loading = isLoading.value
  const error = errorMessage.value
  const myProfile = profileData.value?.profile
  const myId = myProfile?.id
  const myWeight = myProfile?.weight ?? 0
  const canRaid = myWeight >= 300 && !myProfile?.isHidden

  return (
    <div class="leaderboard-screen">
      {/* Заголовок */}
      <div class="leaderboard-header">
        <button class="leaderboard-back-btn" onClick={handleBack}>
          ← Назад
        </button>
        <div class="leaderboard-title">Рейтинг</div>
      </div>

      {/* Подсказка */}
      <div class="leaderboard-hint">
        Чем выше цель, тем дороже рейд.
      </div>

      {/* Ошибка */}
      {error && (
        <div class="leaderboard-error">{error}</div>
      )}

      {/* Загрузка */}
      {loading && entries.length === 0 && (
        <div class="leaderboard-loading">Загрузка рейтинга...</div>
      )}

      {/* Таблица рейтинга */}
      <div class="leaderboard-list">
        {entries.map((entry) => {
          const isMe = entry.isSelf ?? entry.profileId === myId
          return (
            <div
              key={entry.profileId}
              class={`leaderboard-row ${isMe ? 'is-me' : ''}`}
              onClick={() => handleProfileClick(entry.profileId)}
            >
              <div class="leaderboard-position">#{entry.position}</div>
              <div class="leaderboard-league-badge">{leagueBadge(entry.league)}</div>
              <div class="leaderboard-name">{entry.displayName}</div>
              <div class="leaderboard-weight">{formatWeight(entry.weight)}</div>
              {!entry.isSelf && entry.isHidden && (
                <span class="leaderboard-shield-badge">В укрытии</span>
              )}
              {!entry.isSelf && !entry.isHidden && entry.isShielded && (
                <span class="leaderboard-shield-badge">Под щитом</span>
              )}
              {!entry.isSelf && !entry.isHidden && !entry.isShielded && (
                <button
                  class="leaderboard-raid-btn"
                  disabled={!canRaid || loading}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleRaid(entry.profileId)
                  }}
                >
                  ⚔ {entry.raidCost} 🎫
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
