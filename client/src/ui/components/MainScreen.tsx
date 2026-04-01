// Главный экран — Арена Сюрпризов (TZ-Screens 3.2)
// Отображает профиль, билеты, осколки, виджет лиги, кнопки действий

import { useEffect, useRef, useCallback, useState } from 'preact/hooks'
import { signal } from '@preact/signals'
import { League } from '@surprise-arena/shared'
import { injectStyles } from '../utils/injectStyles'
import {
  profileData,
  isLoading,
  errorMessage,
  authToken,
  pushScreen,
  openModal,
} from '../signals/gameState'
import { metaClient } from '../../api/metaClient'
import { connect } from '../../services/DuelClient'
import { shieldConfirmCallback } from './ShieldConfirmModal'
import { platformManager } from '../../platform/PlatformManager'

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'main-screen-styles'

const styles = `
  .main-screen {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0e17 0%, #111827 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 16px;
    box-sizing: border-box;
  }

  .main-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .player-name {
    font-size: 18px;
    font-weight: 700;
    color: #60a5fa;
    cursor: pointer;
    text-decoration: none;
    border: none;
    background: none;
    padding: 0;
  }

  .player-name:hover {
    text-decoration: underline;
  }

  .resource-bar {
    display: flex;
    gap: 16px;
    align-items: center;
  }

  .resource-item {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 14px;
    color: #94a3b8;
  }

  .resource-value {
    font-weight: 700;
    color: #e6f3ff;
  }

  .egg-section {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin: 24px 0;
  }

  .egg-icon {
    font-size: 72px;
    margin-bottom: 8px;
  }

  .egg-weight {
    font-size: 28px;
    font-weight: 800;
    color: #fbbf24;
  }

  .egg-weight-unit {
    font-size: 16px;
    font-weight: 400;
    color: #94a3b8;
    margin-left: 4px;
  }

  .league-widget {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    padding: 12px 16px;
    margin-bottom: 16px;
  }

  .league-title {
    font-size: 14px;
    font-weight: 600;
    margin-bottom: 8px;
  }

  .progress-bar-bg {
    height: 8px;
    background: rgba(255, 255, 255, 0.1);
    border-radius: 4px;
    overflow: hidden;
    margin: 8px 0;
  }

  .progress-bar-fill {
    height: 100%;
    background: linear-gradient(90deg, #22c55e, #4ade80);
    border-radius: 4px;
    transition: width 300ms ease;
  }

  .league-hint {
    font-size: 12px;
    color: #94a3b8;
  }

  .league-rank {
    font-size: 20px;
    font-weight: 700;
    color: #fbbf24;
  }

  .comeback-banner {
    background: linear-gradient(90deg, rgba(251, 146, 60, 0.15), rgba(251, 146, 60, 0.05));
    border: 1px solid rgba(251, 146, 60, 0.3);
    border-radius: 8px;
    padding: 8px 12px;
    margin-bottom: 16px;
    font-size: 13px;
    color: #fb923c;
    font-weight: 600;
  }

  .action-buttons {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-bottom: 16px;
  }

  .btn {
    padding: 14px 20px;
    border: none;
    border-radius: 12px;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    transition: opacity 150ms, transform 100ms;
    text-align: center;
  }

  .btn:active {
    transform: scale(0.97);
  }

  .btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    transform: none;
  }

  .btn-hunt {
    background: linear-gradient(135deg, #dc2626, #ef4444);
    color: #fff;
  }

  .btn-raid {
    background: linear-gradient(135deg, #7c3aed, #8b5cf6);
    color: #fff;
  }

  .btn-hide {
    background: linear-gradient(135deg, #2563eb, #3b82f6);
    color: #fff;
  }

  .rewarded-buttons {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }

  .btn-rewarded {
    background: linear-gradient(135deg, #d97706, #f59e0b);
    color: #fff;
    flex: 1;
    min-width: 120px;
  }

  .rewarded-counter {
    width: 100%;
    text-align: center;
    font-size: 12px;
    color: #94a3b8;
    margin-top: -4px;
  }

  .btn-cost {
    font-size: 12px;
    font-weight: 400;
    opacity: 0.8;
    margin-left: 8px;
  }

  .bottom-nav {
    display: flex;
    justify-content: space-around;
    align-items: center;
    background: rgba(0, 0, 0, 0.6);
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    padding: 8px 0;
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
  }

  .nav-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    background: none;
    border: none;
    color: #6b7280;
    font-size: 10px;
    cursor: pointer;
    padding: 4px 12px;
    transition: color 150ms;
  }

  .nav-btn:hover {
    color: #e6f3ff;
  }

  .nav-btn.active {
    color: #60a5fa;
  }

  .nav-btn:disabled {
    color: #374151;
    cursor: not-allowed;
  }

  .nav-icon {
    font-size: 20px;
  }

  .error-banner {
    background: rgba(220, 38, 38, 0.2);
    border: 1px solid rgba(220, 38, 38, 0.5);
    border-radius: 8px;
    padding: 12px;
    margin-bottom: 12px;
    color: #fca5a5;
    font-size: 13px;
  }

  .loading-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 300;
    color: #e6f3ff;
    font-size: 18px;
  }

  .ticket-timer {
    font-size: 11px;
    color: #6b7280;
  }

  .spacer {
    flex: 1;
  }

  .main-content {
    padding-bottom: 60px;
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

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

// Сигнал для обновления таймера каждую секунду
const regenCountdown = signal('')
// Флаг для предотвращения параллельных запросов bootstrap
let refreshing = false

export function MainScreen() {
  const timerRef = useRef<number>(0)
  const [comebackTimeLeft, setComebackTimeLeft] = useState('')
  const [hideTimeLeft, setHideTimeLeft] = useState('')

  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Таймер: обновляет обратный отсчёт и перезапрашивает bootstrap при достижении regen
  useEffect(() => {
    timerRef.current = window.setInterval(async () => {
      // Обратный отсчёт восстановления билетов
      const tickets = profileData.value?.tickets
      if (!tickets?.nextRegenAt) {
        regenCountdown.value = ''
      } else {
        const diff = new Date(tickets.nextRegenAt).getTime() - Date.now()
        if (diff <= 0) {
          if (!refreshing) {
            refreshing = true
            regenCountdown.value = 'Обновление...'
            try {
              const bootstrap = await metaClient.bootstrap()
              profileData.value = bootstrap
            } catch { /* retry на следующем тике */ } finally {
              refreshing = false
            }
          }
        } else {
          const mins = Math.floor(diff / 60_000)
          const secs = Math.floor((diff % 60_000) / 1000)
          regenCountdown.value = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        }
      }

      // Обратный отсчёт comeback-баффа (вне ветки ticket regen)
      const cb = profileData.value?.comeback
      if (cb?.active && cb.expiresAt) {
        const cbDiff = new Date(cb.expiresAt).getTime() - Date.now()
        if (cbDiff > 0) {
          const cbMins = Math.floor(cbDiff / 60_000)
          const cbSecs = Math.floor((cbDiff % 60_000) / 1000)
          setComebackTimeLeft(`${cbMins}:${String(cbSecs).padStart(2, '0')}`)
        } else {
          setComebackTimeLeft(prev => prev ? '' : prev)
        }
      } else {
        setComebackTimeLeft(prev => prev ? '' : prev)
      }

      // Обратный отсчёт укрытия
      const hideUntil = profileData.value?.profile?.hideUntil
      if (hideUntil) {
        const hideDiff = new Date(hideUntil).getTime() - Date.now()
        if (hideDiff > 0) {
          const hideHours = Math.floor(hideDiff / 3600000)
          const hideMins = Math.floor((hideDiff % 3600000) / 60000)
          setHideTimeLeft(hideHours > 0 ? `${hideHours}ч ${hideMins}м` : `${hideMins}м`)
        } else {
          setHideTimeLeft('')
        }
      } else {
        setHideTimeLeft('')
      }
    }, 1000)
    return () => window.clearInterval(timerRef.current)
  }, [])

  // Непосредственный запуск охоты (без проверки щита)
  const startHunt = useCallback(async () => {
    if (isLoading.value) return
    isLoading.value = true
    errorMessage.value = null
    try {
      const response = await metaClient.startHunt()
      await connect(response.duelId, response.joinToken)
      pushScreen('battle-attacker')
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Ошибка запуска охоты'
    } finally {
      isLoading.value = false
    }
  }, [])

  // Обработчик охоты — проверяем укрытие и щит перед началом
  const handleHunt = useCallback(() => {
    // Проверка укрытия — предупреждаем, что атака снимет укрытие
    if (profileData.value?.profile?.isHidden) {
      if (!window.confirm('Вы в укрытии. Начало боя снимет укрытие. Продолжить?')) {
        return
      }
    }
    // Проверка щита
    const shield = profileData.value?.profile.shieldUntil
    if (shield && new Date(shield).getTime() > Date.now()) {
      shieldConfirmCallback.value = () => startHunt()
      openModal('shield-remove')
      return
    }
    startHunt()
  }, [startHunt])

  // Обработчик перехода к рейтингу (рейд)
  const handleRaid = useCallback(() => {
    pushScreen('leaderboard')
  }, [])

  // Обработчик перехода к укрытию
  const handleHide = useCallback(() => {
    pushScreen('hide')
  }, [])

  // Обработчик просмотра рекламного видео
  const handleRewardedAd = useCallback(async (rewardType: 'ticket' | 'mass_restore') => {
    if (isLoading.value) return
    const adsProvider = platformManager.getAdsProvider()
    if (!adsProvider) {
      errorMessage.value = 'Реклама недоступна'
      return
    }

    isLoading.value = true
    errorMessage.value = null
    try {
      // 1. Показываем рекламу через SDK платформы
      const adResult = await adsProvider.showRewardedAd('daily_bonus')
      if (adResult.status !== 'completed') {
        if (adResult.status === 'error') {
          errorMessage.value = adResult.errorMessage ?? 'Ошибка показа рекламы'
        } else if (adResult.status === 'not_available') {
          errorMessage.value = 'Реклама сейчас недоступна'
        } else if (adResult.status === 'skipped') {
          errorMessage.value = 'Просмотр не завершён'
        }
        // Пропущена или ошибка — не начисляем
        return
      }
      // 2. Запрашиваем награду на сервере (передаём payload SDK как proof)
      const idempotencyKey = `${Date.now()}_${Math.random().toString(36).slice(2)}`
      const adSignature = adResult.providerPayload ? JSON.stringify(adResult.providerPayload) : 'sdk-completed'
      await metaClient.claimReward(rewardType, idempotencyKey, adSignature)
      // 3. Обновляем профиль
      const bootstrap = await metaClient.bootstrap()
      profileData.value = bootstrap
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Ошибка получения награды'
    } finally {
      isLoading.value = false
    }
  }, [])

  const handleProfileClick = useCallback(() => pushScreen('profile'), [])

  const data = profileData.value
  const loading = isLoading.value
  const error = errorMessage.value

  // Состояние загрузки
  if (!data) {
    return (
      <div class="main-screen">
        <div class="loading-overlay">Загрузка...</div>
      </div>
    )
  }

  const { profile, tickets, shards, comeback } = data
  const hasTickets = tickets.count > 0
  const isHidden = profile.isHidden
  const canAct = hasTickets
  const regenTime = regenCountdown.value

  // Прогресс для Лиги роста
  const progressToSurprise = Math.min((profile.weight / 500) * 100, 100)
  const gramsLeft = Math.max(500 - profile.weight, 0)

  return (
    <div class="main-screen">
      <div class="main-content">
        {/* Заголовок: имя + ресурсы */}
        <div class="main-header">
          <button class="player-name" onClick={handleProfileClick}>
            {profile.displayName}
          </button>
          <div class="resource-bar">
            <div class="resource-item">
              <span>🎫</span>
              <span class="resource-value">{tickets.count}</span>
              <span>/{tickets.maxTickets}</span>
            </div>
            {regenTime && (
              <span class="ticket-timer">{regenTime}</span>
            )}
            <div class="resource-item">
              <span>💎</span>
              <span class="resource-value">{shards.balance}</span>
            </div>
          </div>
        </div>

        {/* Ошибка */}
        {error && (
          <div class="error-banner">{error}</div>
        )}

        {/* Яйцо */}
        <div class="egg-section">
          <div class="egg-icon">{profile.league === League.Surprise ? '🥚' : '🥚'}</div>
          <div class="egg-weight">
            {formatWeight(profile.weight)}
            <span class="egg-weight-unit">
              {profile.league === League.Surprise ? '⭐' : '🌱'}
            </span>
          </div>
        </div>

        {/* Виджет лиги */}
        <div class="league-widget">
          {profile.league === League.Growth ? (
            <>
              <div class="league-title">🌱 Лига роста</div>
              <div class="progress-bar-bg">
                <div
                  class="progress-bar-fill"
                  style={{ width: `${progressToSurprise}%` }}
                />
              </div>
              <div class="league-hint">
                {gramsLeft > 50
                  ? `Ещё ${gramsLeft} г до Лиги сюрпризов`
                  : 'Почти на месте!'}
              </div>
            </>
          ) : (
            <>
              <div class="league-title">⭐ Лига сюрпризов</div>
              <div class="league-rank">
                #{data.hourlyPrize.myPosition ?? '—'}
              </div>
              {profile.weight < 500 && profile.weight >= 300 && (
                <div class="league-hint" style={{ color: '#fb923c' }}>
                  Внимание: ниже порога входа. При выходе — заново 500 г
                </div>
              )}
            </>
          )}
        </div>

        {/* Бафф усиления с таймером обратного отсчёта */}
        {comeback && comeback.active && (
          <div class="comeback-banner">
            🔥 ×{comeback.multiplier ?? 2} ещё {comeback.winsLeft ?? 0} побед
            {comebackTimeLeft && ` · ${comebackTimeLeft}`}
          </div>
        )}

        {/* Укрытие */}
        {isHidden && (
          <div class="comeback-banner" style={{ borderColor: 'rgba(96,165,250,0.3)', color: '#60a5fa' }}>
            💤 Укрытие ({hideTimeLeft}) — атака снимет защиту
          </div>
        )}

        {/* Кнопки действий */}
        <div class="action-buttons">
          <button
            class="btn btn-hunt"
            disabled={!canAct || loading}
            onClick={handleHunt}
          >
            ⚔ Охота
            <span class="btn-cost">1 🎫</span>
          </button>

          <button
            class="btn btn-raid"
            onClick={handleRaid}
          >
            🏆 Рейтинг
          </button>

          {/* Кнопка укрытия — если уже в укрытии, показываем статус */}
          <button
            class="btn btn-hide"
            onClick={handleHide}
          >
            💤 {profile.isHidden ? 'В укрытии' : 'Укрытие'}
          </button>

          {/* Рекламные награды */}
          {data.rewardedAds && data.rewardedAds.claimsToday < data.rewardedAds.maxPerDay && (
            <div class="rewarded-buttons">
              <button
                class="btn btn-rewarded"
                disabled={loading}
                onClick={() => handleRewardedAd('ticket')}
              >
                🎬 +1 билет
              </button>
              <button
                class="btn btn-rewarded"
                disabled={loading}
                onClick={() => handleRewardedAd('mass_restore')}
              >
                🎬 +100г
              </button>
              <div class="rewarded-counter">
                {data.rewardedAds.claimsToday}/{data.rewardedAds.maxPerDay} сегодня
              </div>
            </div>
          )}

          <button
            class="btn"
            disabled
            style={{ opacity: 0.4, cursor: 'not-allowed' }}
          >
            🎖 Боевой пропуск
          </button>
        </div>
      </div>

      {/* Нижняя навигация вынесена в ScreenManager (euu) */}

      {/* Dev-панель (только Standalone) */}
      {__PLATFORM__ === 'standalone' && (
        <div style={{
          marginTop: '16px', padding: '12px', background: 'rgba(250,204,21,0.1)',
          border: '1px solid rgba(250,204,21,0.3)', borderRadius: '8px',
        }}>
          <div style={{ fontSize: '11px', color: '#facc15', marginBottom: '8px' }}>
            🛠 DEV: Standalone
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button style={devBtnStyle} onClick={async () => {
              await fetch('/api/v1/dev/give-tickets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken.value}` },
                body: JSON.stringify({ count: 10 }),
              })
              profileData.value = await metaClient.bootstrap()
            }}>+10 билетов</button>
            <button style={devBtnStyle} onClick={async () => {
              await fetch('/api/v1/dev/give-shards', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken.value}` },
                body: JSON.stringify({ count: 100 }),
              })
              profileData.value = await metaClient.bootstrap()
            }}>+100 осколков</button>
            <button style={devBtnStyle} onClick={async () => {
              await fetch('/api/v1/dev/set-weight', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken.value}` },
                body: JSON.stringify({ weight: 500 }),
              })
              profileData.value = await metaClient.bootstrap()
            }}>Масса → 500г</button>
            <button style={devBtnStyle} onClick={async () => {
              await fetch('/api/v1/dev/grant-vip', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken.value}` },
                body: JSON.stringify({ hours: 24 }),
              })
              profileData.value = await metaClient.bootstrap()
            }}>VIP 24h</button>
            <button style={devBtnStyle} onClick={async () => {
              await fetch('/api/v1/dev/clear-lock', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken.value}` },
              })
              alert('Lock сброшен')
            }}>Сбросить lock</button>
          </div>
        </div>
      )}

      {/* Оверлей загрузки */}
      {loading && (
        <div class="loading-overlay">Загрузка...</div>
      )}
    </div>
  )
}

const devBtnStyle = {
  padding: '6px 12px', fontSize: '12px', background: 'rgba(250,204,21,0.2)',
  border: '1px solid #facc15', borderRadius: '6px', color: '#facc15', cursor: 'pointer',
}
