// Экран рейтинга — Арена Сюрпризов (TZ-Screens 3.10)
// Таблица лучших игроков с кнопками рейда

import { useEffect, useCallback, useRef, useState } from 'preact/hooks'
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
  openModal,
} from '../signals/gameState'
import { metaClient } from '../../api/metaClient'
import { connect } from '../../services/DuelClient'
import { shieldConfirmCallback } from './ShieldConfirmModal'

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
    padding: 5px 10px;
    font-size: 11px;
    font-weight: 700;
    color: #94a3b8;
    white-space: nowrap;
    background: rgba(148, 163, 184, 0.15);
    border-radius: 8px;
    text-align: center;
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

  .leaderboard-cooldown-badge {
    font-size: 11px;
    color: #fbbf24;
    white-space: nowrap;
    padding: 4px 8px;
    background: rgba(251, 191, 36, 0.1);
    border-radius: 6px;
  }

  .leaderboard-floating-badge {
    position: fixed;
    left: 16px;
    right: 16px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    background: rgba(10, 14, 23, 0.92);
    border: 1px solid rgba(96, 165, 250, 0.4);
    border-radius: 10px;
    z-index: 100;
    cursor: pointer;
    backdrop-filter: blur(8px);
    transition: opacity 200ms ease, transform 200ms ease;
  }

  .leaderboard-floating-badge--top {
    top: 12px;
  }

  .leaderboard-floating-badge--bottom {
    bottom: 72px;
  }

  .leaderboard-floating-badge--hidden {
    opacity: 0;
    pointer-events: none;
    transform: translateY(0);
  }

  .leaderboard-floating-badge .fb-position {
    font-size: 16px;
    font-weight: 700;
    color: #fbbf24;
    min-width: 32px;
    text-align: center;
  }

  .leaderboard-floating-badge .fb-name {
    flex: 1;
    font-size: 14px;
    font-weight: 600;
    color: #e6f3ff;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .leaderboard-floating-badge .fb-weight {
    font-size: 14px;
    color: #94a3b8;
  }

  .leaderboard-floating-badge .fb-arrow {
    font-size: 14px;
    color: #60a5fa;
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

  // Непосредственный запуск рейда (без проверки щита)
  const startRaid = useCallback(async (targetId: string) => {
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

  // Обработчик рейда — проверяем укрытие и щит перед началом
  const handleRaid = useCallback((targetId: string) => {
    // Проверка укрытия
    if (profileData.value?.profile?.isHidden) {
      if (!window.confirm('Вы в укрытии. Начало боя снимет укрытие. Продолжить?')) {
        return
      }
    }
    // Проверка щита
    const shield = profileData.value?.profile.shieldUntil
    if (shield && new Date(shield).getTime() > Date.now()) {
      shieldConfirmCallback.value = () => startRaid(targetId)
      openModal('shield-remove')
      return
    }
    startRaid(targetId)
  }, [startRaid])

  // Обработчик перехода к профилю
  const handleProfileClick = useCallback((id: string) => {
    selectedProfileId.value = id
    pushScreen('profile-other')
  }, [])

  // Refs для scroll-контейнера и строки игрока (ng3/cvx)
  const listRef = useRef<HTMLDivElement>(null)
  const myRowRef = useRef<HTMLDivElement>(null)

  // Позиция floating badge: 'top' | 'bottom' | 'hidden'
  const [badgePos, setBadgePos] = useState<'top' | 'bottom' | 'hidden'>('hidden')

  const entries = leaderboardData.value
  const loading = isLoading.value
  const error = errorMessage.value
  const myProfile = profileData.value?.profile
  const myId = myProfile?.id
  const myWeight = myProfile?.weight ?? 0
  const canRaid = myWeight >= 300

  // Данные игрока для floating badge
  const myEntry = entries.find((e) => e.isSelf ?? e.profileId === myId)

  // Слушатель scroll — определяем видимость строки игрока (ng3/cvx)
  // window scroll (capture) ловит скролл всех контейнеров, listRef — guard для mount
  useEffect(() => {
    const container = listRef.current
    if (!container) return

    function checkVisibility() {
      const row = myRowRef.current
      if (!row) {
        setBadgePos('hidden')
        return
      }
      const rect = row.getBoundingClientRect()
      const viewTop = 0
      const viewBottom = window.innerHeight

      if (rect.bottom < viewTop + 60) {
        // Строка игрока выше видимой области
        setBadgePos('top')
      } else if (rect.top > viewBottom - 80) {
        // Строка игрока ниже видимой области
        setBadgePos('bottom')
      } else {
        setBadgePos('hidden')
      }
    }

    // Throttle — не чаще раза в 100мс при интенсивном скролле
    let ticking = false
    function onScroll() {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(() => {
          checkVisibility()
          ticking = false
        })
      }
    }

    // Проверяем при первом рендере и при скролле
    checkVisibility()
    window.addEventListener('scroll', onScroll, true)
    return () => window.removeEventListener('scroll', onScroll, true)
  }, [entries.length])

  // Клик по badge — скролл к строке игрока
  const scrollToMyRow = useCallback(() => {
    myRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [])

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

      {/* Плавающая плашка позиции игрока (ng3/cvx) */}
      {myEntry && (
        <div
          class={`leaderboard-floating-badge leaderboard-floating-badge--${badgePos} ${badgePos === 'hidden' ? 'leaderboard-floating-badge--hidden' : ''}`}
          onClick={scrollToMyRow}
        >
          <span class="fb-position">#{myEntry.position}</span>
          <span class="fb-name">{myEntry.displayName}</span>
          <span class="fb-weight">{formatWeight(myEntry.weight)}</span>
          <span class="fb-arrow">{badgePos === 'top' ? '↑' : '↓'}</span>
        </div>
      )}

      {/* Таблица рейтинга */}
      <div class="leaderboard-list" ref={listRef}>
        {entries.map((entry) => {
          const isMe = entry.isSelf ?? entry.profileId === myId
          return (
            <div
              key={entry.profileId}
              ref={isMe ? myRowRef : undefined}
              class={`leaderboard-row ${isMe ? 'is-me' : ''}`}
              onClick={() => handleProfileClick(entry.profileId)}
            >
              <div class="leaderboard-position">#{entry.position}</div>
              <div class="leaderboard-league-badge">{leagueBadge(entry.league)}</div>
              <div class="leaderboard-name">{entry.displayName}</div>
              <div class="leaderboard-weight">{formatWeight(entry.weight)}</div>
              {entry.isHidden && (
                <span class="leaderboard-shield-badge">💤 Укрытие</span>
              )}
              {!entry.isHidden && entry.isShielded && (
                <span class="leaderboard-shield-badge">🛡️ Щит</span>
              )}
              {!isMe && !entry.isHidden && !entry.isShielded && entry.hasCooldown && (
                <span class="leaderboard-cooldown-badge">⏳ Перезарядка</span>
              )}
              {!isMe && !entry.isHidden && !entry.isShielded && !entry.hasCooldown && (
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
