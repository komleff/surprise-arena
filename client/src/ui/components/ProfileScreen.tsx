// Экран профиля — Арена Сюрпризов (TZ-Screens 3.3–3.4)
// Отображает свой или чужой профиль с кнопкой рейда

import { useEffect, useCallback } from 'preact/hooks'
import { signal } from '@preact/signals'
import type { ProfilePublic } from '@surprise-arena/shared'
import { League } from '@surprise-arena/shared'
import { injectStyles } from '../utils/injectStyles'
import {
  popScreen,
  pushScreen,
  navigateTo,
  openModal,
  selectedProfileId,
  profileData,
  isLoading,
  errorMessage,
} from '../signals/gameState'
import { shieldConfirmCallback } from './ShieldConfirmModal'
import { metaClient } from '../../api/metaClient'
import { connect } from '../../services/DuelClient'

// ---------------------------------------------------------------------------
// Локальные сигналы
// ---------------------------------------------------------------------------

const otherProfile = signal<ProfilePublic | null>(null)

/** Статистика коллекции для собственного профиля */
const ownCollectionStats = signal<{ total: number; unique: number } | null>(null)

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'profile-screen-styles'

const styles = `
  .profile-screen {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0e17 0%, #111827 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 16px;
    box-sizing: border-box;
  }

  .profile-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 24px;
  }

  .profile-back-btn {
    background: none;
    border: none;
    color: #60a5fa;
    font-size: 16px;
    cursor: pointer;
    padding: 8px;
  }

  .profile-header-title {
    font-size: 20px;
    font-weight: 700;
  }

  .profile-card {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 16px;
    padding: 24px;
    text-align: center;
    margin-bottom: 20px;
  }

  .profile-avatar {
    font-size: 56px;
    margin-bottom: 12px;
  }

  .profile-name {
    font-size: 22px;
    font-weight: 800;
    margin-bottom: 8px;
  }

  .profile-league {
    font-size: 14px;
    font-weight: 600;
    margin-bottom: 4px;
  }

  .profile-league.growth {
    color: #22c55e;
  }

  .profile-league.surprise {
    color: #fbbf24;
  }

  .profile-stats {
    display: flex;
    justify-content: center;
    gap: 24px;
    margin-top: 16px;
  }

  .profile-stat {
    text-align: center;
  }

  .profile-stat-value {
    font-size: 24px;
    font-weight: 800;
    color: #e6f3ff;
  }

  .profile-stat-label {
    font-size: 11px;
    color: #6b7280;
    margin-top: 2px;
  }

  .profile-rank {
    font-size: 14px;
    color: #fbbf24;
    font-weight: 600;
    margin-top: 8px;
  }

  .profile-badges {
    display: flex;
    gap: 8px;
    justify-content: center;
    flex-wrap: wrap;
    margin-top: 8px;
  }

  .profile-badge {
    padding: 4px 10px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 700;
  }

  .profile-badge-vip {
    background: rgba(250, 204, 21, 0.15);
    color: #facc15;
    border: 1px solid rgba(250, 204, 21, 0.3);
  }

  .profile-badge-premium {
    background: rgba(168, 85, 247, 0.15);
    color: #a855f7;
    border: 1px solid rgba(168, 85, 247, 0.3);
  }

  .profile-badge-comeback {
    background: rgba(251, 146, 60, 0.15);
    color: #fb923c;
    border: 1px solid rgba(251, 146, 60, 0.3);
  }

  .profile-figurines {
    display: flex;
    justify-content: center;
    gap: 24px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    padding: 16px;
    margin-bottom: 20px;
  }

  .profile-figurine-stat {
    text-align: center;
  }

  .profile-figurine-value {
    font-size: 20px;
    font-weight: 700;
    color: #e6f3ff;
  }

  .profile-figurine-label {
    font-size: 11px;
    color: #6b7280;
    margin-top: 2px;
  }

  .profile-collection-btn {
    padding: 12px 20px;
    border: 1px solid rgba(96, 165, 250, 0.3);
    border-radius: 12px;
    background: rgba(96, 165, 250, 0.1);
    color: #60a5fa;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    width: 100%;
    text-align: center;
    margin-bottom: 12px;
    transition: opacity 150ms, transform 100ms;
  }

  .profile-collection-btn:active {
    transform: scale(0.97);
  }

  .profile-raid-btn {
    padding: 14px 20px;
    border: none;
    border-radius: 12px;
    background: linear-gradient(135deg, #7c3aed, #8b5cf6);
    color: #fff;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    width: 100%;
    text-align: center;
    margin-bottom: 12px;
    transition: opacity 150ms, transform 100ms;
  }

  .profile-raid-btn:active {
    transform: scale(0.97);
  }

  .profile-raid-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    transform: none;
  }

  .profile-raid-hint {
    font-size: 12px;
    color: #6b7280;
    text-align: center;
  }

  .profile-error {
    background: rgba(220, 38, 38, 0.2);
    border: 1px solid rgba(220, 38, 38, 0.5);
    border-radius: 8px;
    padding: 12px;
    margin-bottom: 12px;
    color: #fca5a5;
    font-size: 13px;
  }

  .profile-loading {
    text-align: center;
    padding: 40px 0;
    color: #6b7280;
    font-size: 14px;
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

/** Профиль: читает selectedProfileId из signal. null → свой профиль. */
export function ProfileScreen() {
  const profileId = selectedProfileId.value
  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Загружаем чужой профиль
  useEffect(() => {
    if (!profileId) {
      otherProfile.value = null
      return
    }
    let cancelled = false
    async function load() {
      isLoading.value = true
      errorMessage.value = null
      try {
        const data = await metaClient.getProfile(profileId!)
        if (!cancelled) {
          otherProfile.value = data
        }
      } catch (err) {
        if (!cancelled) {
          errorMessage.value = err instanceof Error ? err.message : 'Ошибка загрузки профиля'
        }
      } finally {
        if (!cancelled) {
          isLoading.value = false
        }
      }
    }
    load()
    return () => { cancelled = true }
  }, [profileId])

  // Загружаем статистику коллекции для собственного профиля
  useEffect(() => {
    if (profileId) return
    let cancelled = false
    async function loadStats() {
      try {
        const data = await metaClient.getCollection()
        if (!cancelled) {
          ownCollectionStats.value = data.stats
        }
      } catch {
        // Не блокируем отображение профиля при ошибке загрузки коллекции
      }
    }
    loadStats()
    return () => { cancelled = true }
  }, [profileId])

  // Сбрасываем selectedProfileId при показе собственного профиля
  useEffect(() => {
    if (!profileId) {
      selectedProfileId.value = null
    }
  }, [profileId])

  // Обработчик «Назад»
  const handleBack = useCallback(() => {
    selectedProfileId.value = null
    popScreen()
  }, [])

  // Обработчик «Коллекция»
  const handleCollection = useCallback(() => {
    pushScreen('collection')
  }, [])

  // Запуск рейда (без проверки щита — вызывается после подтверждения)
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

  // Обработчик рейда — проверяем щит перед началом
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

  const loading = isLoading.value
  const error = errorMessage.value
  const isOwnProfile = !profileId
  const myProfile = profileData.value?.profile

  // Определяем данные для отображения
  let displayName = ''
  let weight = 0
  let league: League = League.Growth
  let position = 0
  let figurineCount = 0
  let uniqueFigurineCount = 0
  let canRaid = false
  let raidCost = 0
  let targetId = ''

  if (isOwnProfile && myProfile) {
    displayName = myProfile.displayName
    weight = myProfile.weight
    league = myProfile.league
    position = profileData.value?.hourlyPrize.myPosition ?? 0
    // Счётчики фигурок — из статистики коллекции
    figurineCount = ownCollectionStats.value?.total ?? 0
    uniqueFigurineCount = ownCollectionStats.value?.unique ?? 0
  } else if (!isOwnProfile && otherProfile.value) {
    const other = otherProfile.value
    displayName = other.displayName
    weight = other.weight
    league = other.league
    position = other.position
    figurineCount = other.figurineCount
    uniqueFigurineCount = other.uniqueFigurineCount
    canRaid = other.canRaid
    raidCost = other.raidCost
    targetId = other.id
  }

  // Проверка возможности рейда (свой профиль — нельзя)
  const myWeight = myProfile?.weight ?? 0
  const canDoRaid = !isOwnProfile && canRaid && myWeight >= 300 && !myProfile?.isHidden

  // Загрузка чужого профиля
  if (!isOwnProfile && !otherProfile.value && loading) {
    return (
      <div class="profile-screen">
        <div class="profile-header">
          <button class="profile-back-btn" onClick={handleBack}>
            ← Назад
          </button>
          <div class="profile-header-title">Профиль</div>
        </div>
        <div class="profile-loading">Загрузка профиля...</div>
      </div>
    )
  }

  return (
    <div class="profile-screen">
      {/* Заголовок */}
      <div class="profile-header">
        <button class="profile-back-btn" onClick={handleBack}>
          ← Назад
        </button>
        <div class="profile-header-title">
          {isOwnProfile ? 'Мой профиль' : 'Профиль'}
        </div>
      </div>

      {/* Ошибка */}
      {error && (
        <div class="profile-error">{error}</div>
      )}

      {/* Карточка профиля */}
      <div class="profile-card">
        <div class="profile-avatar">🥚</div>
        <div class="profile-name">{displayName}</div>
        <div class={`profile-league ${league === League.Surprise ? 'surprise' : 'growth'}`}>
          {league === League.Surprise ? '⭐ Лига сюрпризов' : '🌱 Лига роста'}
        </div>
        {position > 0 && (
          <div class="profile-rank">#{position} в рейтинге</div>
        )}

        {/* Статусы Premium/VIP/Comeback */}
        {isOwnProfile && (
          <div class="profile-badges">
            {profileData.value?.profile?.isVip && (
              <span class="profile-badge profile-badge-vip">👑 VIP</span>
            )}
            {!profileData.value?.profile?.isVip && profileData.value?.profile?.isPremium && (
              <span class="profile-badge profile-badge-premium">⭐ Премиум</span>
            )}
            {profileData.value?.comeback?.active && (
              <span class="profile-badge profile-badge-comeback">🔥 ×{profileData.value.comeback.multiplier ?? 2} ({profileData.value.comeback.winsLeft ?? 0} побед)</span>
            )}
          </div>
        )}

        <div class="profile-stats">
          <div class="profile-stat">
            <div class="profile-stat-value">{formatWeight(weight)}</div>
            <div class="profile-stat-label">Масса</div>
          </div>
        </div>
      </div>

      {/* Фигурки */}
      <div class="profile-figurines">
        <div class="profile-figurine-stat">
          <div class="profile-figurine-value">{figurineCount}</div>
          <div class="profile-figurine-label">Всего фигурок</div>
        </div>
        <div class="profile-figurine-stat">
          <div class="profile-figurine-value">{uniqueFigurineCount}</div>
          <div class="profile-figurine-label">Уникальных</div>
        </div>
      </div>

      {/* Кнопка «Коллекция» */}
      <button class="profile-collection-btn" onClick={handleCollection}>
        🏆 Коллекция
      </button>

      {/* Кнопка рейда — только для чужого профиля */}
      {!isOwnProfile && (
        <>
          <button
            class="profile-raid-btn"
            disabled={!canDoRaid || loading}
            onClick={() => handleRaid(targetId)}
          >
            ⚔ Рейд — {raidCost} 🎫
          </button>
          {!canRaid && !isOwnProfile && otherProfile.value && (
            <div class="profile-raid-hint">
              {otherProfile.value.weight < 300
                ? 'Нельзя атаковать: масса цели ниже 300 г'
                : 'Рейд недоступен'}
            </div>
          )}
          {myWeight < 300 && (
            <div class="profile-raid-hint">
              Рейд доступен с 300 г
            </div>
          )}
        </>
      )}
    </div>
  )
}
