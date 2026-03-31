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
    background: linear-gradient(180deg, #0b1628 0%, #0d2137 40%, #0a1a2e 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    box-sizing: border-box;
    position: relative;
    overflow: hidden;
  }

  .main-content {
    display: flex;
    flex-direction: column;
    flex: 1;
    padding: 12px 16px 70px;
    position: relative;
    z-index: 1;
  }

  /* === Шапка: имя + ресурсы === */
  .main-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
  }

  .player-name {
    font-size: 15px;
    font-weight: 700;
    color: #ffffff;
    cursor: pointer;
    text-decoration: none;
    border: none;
    background: none;
    padding: 4px 0;
    text-shadow: 0 1px 4px rgba(0,0,0,0.5);
  }

  .resource-bar {
    display: flex;
    gap: 14px;
    align-items: center;
  }

  .resource-item {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 15px;
    font-weight: 700;
    color: #ffffff;
    text-shadow: 0 1px 4px rgba(0,0,0,0.5);
  }

  /* === Виджет лиги === */
  .league-widget {
    text-align: center;
    margin-bottom: 4px;
  }

  .league-title {
    font-size: 18px;
    font-weight: 800;
    color: #ffffff;
    text-shadow: 0 2px 8px rgba(0,0,0,0.5);
    margin-bottom: 8px;
  }

  .progress-bar-bg {
    height: 32px;
    background: rgba(0, 0, 0, 0.4);
    border-radius: 16px;
    overflow: hidden;
    position: relative;
    border: 2px solid rgba(255,255,255,0.15);
  }

  .progress-bar-fill {
    height: 100%;
    background: linear-gradient(90deg, #22c55e, #4ade80);
    border-radius: 14px;
    transition: width 300ms ease;
  }

  .progress-bar-text {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    font-weight: 800;
    color: #ffffff;
    text-shadow: 0 1px 3px rgba(0,0,0,0.7);
  }

  .league-rank {
    font-size: 20px;
    font-weight: 700;
    color: #fbbf24;
  }

  .league-hint {
    font-size: 12px;
    color: #94a3b8;
  }

  /* === Бафф === */
  .comeback-banner {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin-top: 6px;
    padding: 4px 12px;
    font-size: 13px;
    font-weight: 700;
    color: #facc15;
    text-shadow: 0 1px 4px rgba(0,0,0,0.5);
  }

  .comeback-badge {
    background: linear-gradient(135deg, #f59e0b, #d97706);
    color: #000;
    font-weight: 900;
    font-size: 14px;
    padding: 2px 8px;
    border-radius: 6px;
  }

  /* === Секция яйца === */
  .egg-section {
    display: flex;
    flex-direction: column;
    align-items: center;
    flex: 1;
    justify-content: center;
    position: relative;
    margin: 8px 0;
    min-height: 200px;
  }

  .egg-pedestal {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .egg-icon {
    font-size: 120px;
    filter: drop-shadow(0 8px 24px rgba(0,0,0,0.6));
    line-height: 1;
    margin-bottom: -8px;
  }

  .pedestal {
    width: 80px;
    height: 30px;
    background: linear-gradient(180deg, #4a5568, #2d3748, #1a202c);
    border-radius: 4px 4px 8px 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.5);
    position: relative;
  }

  .pedestal::before {
    content: '';
    position: absolute;
    top: -6px;
    left: -8px;
    right: -8px;
    height: 10px;
    background: linear-gradient(180deg, #718096, #4a5568);
    border-radius: 4px 4px 0 0;
  }

  .egg-weight {
    font-size: 42px;
    font-weight: 900;
    color: #22d3ee;
    text-shadow: 0 0 20px rgba(34,211,238,0.4), 0 2px 8px rgba(0,0,0,0.5);
    margin-top: 8px;
  }

  .egg-progress-hint {
    font-size: 14px;
    color: #94a3b8;
    margin-top: 4px;
    text-align: center;
  }

  /* === Уведомление об укрытии === */
  .hidden-banner {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 6px 12px;
    font-size: 13px;
    color: #60a5fa;
    font-weight: 600;
  }

  /* === Кнопки действий (ряд: Укрытие | Охота | Рейд) === */
  .action-row {
    display: flex;
    align-items: stretch;
    gap: 10px;
    margin-bottom: 8px;
  }

  .btn-side {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    width: 64px;
    padding: 10px 4px;
    border: none;
    border-radius: 12px;
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
    transition: opacity 150ms, transform 100ms;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .btn-side:active { transform: scale(0.95); }
  .btn-side:disabled { opacity: 0.4; cursor: not-allowed; transform: none; }

  .btn-side-icon {
    font-size: 24px;
  }

  .btn-hide {
    background: linear-gradient(180deg, #f97316, #ea580c);
    color: #fff;
  }

  .btn-raid {
    background: linear-gradient(180deg, #a855f7, #7c3aed);
    color: #fff;
  }

  .btn-hunt {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 16px 20px;
    border: none;
    border-radius: 14px;
    font-size: 20px;
    font-weight: 800;
    cursor: pointer;
    background: linear-gradient(180deg, #22c55e, #16a34a);
    color: #fff;
    text-shadow: 0 2px 4px rgba(0,0,0,0.3);
    box-shadow: 0 4px 12px rgba(34,197,94,0.4);
    transition: opacity 150ms, transform 100ms;
  }

  .btn-hunt:active { transform: scale(0.97); }
  .btn-hunt:disabled { opacity: 0.4; cursor: not-allowed; transform: none; box-shadow: none; }

  .btn-hunt-cost {
    font-size: 16px;
    opacity: 0.9;
  }

  /* === Инфо о билетах === */
  .ticket-info {
    text-align: center;
    font-size: 13px;
    color: #94a3b8;
    margin-bottom: 12px;
  }

  .ticket-regen {
    color: #6b7280;
  }

  /* === Ошибка === */
  .error-banner {
    background: rgba(220, 38, 38, 0.2);
    border: 1px solid rgba(220, 38, 38, 0.5);
    border-radius: 8px;
    padding: 10px 12px;
    margin-bottom: 8px;
    color: #fca5a5;
    font-size: 13px;
    text-align: center;
  }

  /* === Загрузка === */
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

  /* === Рекламные кнопки === */
  .rewarded-buttons {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 12px;
  }

  .btn-rewarded {
    flex: 1;
    min-width: 120px;
    padding: 10px 12px;
    border: none;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    background: linear-gradient(135deg, #d97706, #f59e0b);
    color: #fff;
    transition: opacity 150ms, transform 100ms;
  }

  .btn-rewarded:active { transform: scale(0.97); }
  .btn-rewarded:disabled { opacity: 0.4; cursor: not-allowed; }

  .rewarded-counter {
    width: 100%;
    text-align: center;
    font-size: 12px;
    color: #6b7280;
    margin-top: -2px;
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
        {/* Шапка: имя + ресурсы */}
        <div class="main-header">
          <button class="player-name" onClick={handleProfileClick}>
            {profile.displayName}
          </button>
          <div class="resource-bar">
            <div class="resource-item">
              <span>🎫</span> {tickets.count}
            </div>
            <div class="resource-item">
              <span>💎</span> {shards.balance}
            </div>
          </div>
        </div>

        {/* Ошибка */}
        {error && <div class="error-banner">{error}</div>}

        {/* Виджет лиги */}
        <div class="league-widget">
          {profile.league === League.Growth ? (
            <>
              <div class="league-title">Лига роста</div>
              <div class="progress-bar-bg">
                <div
                  class="progress-bar-fill"
                  style={{ width: `${progressToSurprise}%` }}
                />
                <div class="progress-bar-text">
                  {Math.round(profile.weight)}гр/{500}гр
                </div>
              </div>
            </>
          ) : (
            <>
              <div class="league-title">Лига сюрпризов</div>
              <div class="league-rank">
                #{data.hourlyPrize.myPosition ?? '—'}
              </div>
              {profile.weight < 500 && profile.weight >= 300 && (
                <div class="league-hint" style={{ color: '#fb923c' }}>
                  Внимание: ниже порога. При выходе — заново 500 г
                </div>
              )}
            </>
          )}
        </div>

        {/* Бафф усиления */}
        {comeback && comeback.active && (
          <div class="comeback-banner">
            <span class="comeback-badge">x{comeback.multiplier ?? 2}</span>
            <span>на {comeback.winsLeft ?? 0} побед!</span>
            {comebackTimeLeft && <span>{comebackTimeLeft}</span>}
          </div>
        )}

        {/* Яйцо на постаменте */}
        <div class="egg-section">
          <div class="egg-pedestal">
            <div class="egg-icon">🥚</div>
            <div class="pedestal" />
          </div>
          <div class="egg-weight">{Math.round(profile.weight)}гр</div>
          {profile.league === League.Growth && gramsLeft > 0 && (
            <div class="egg-progress-hint">
              Ещё {gramsLeft} гр. до лиги сюрпризов!
            </div>
          )}
        </div>

        {/* Укрытие */}
        {isHidden && (
          <div class="hidden-banner">
            💤 Вы в укрытии — атака снимет его
          </div>
        )}

        {/* Кнопки действий: Укрытие | Охота | Рейд */}
        <div class="action-row">
          <button class="btn-side btn-hide" onClick={handleHide}>
            <span class="btn-side-icon">🏠</span>
            Укрытие
          </button>

          <button
            class="btn-hunt"
            disabled={!canAct || loading}
            onClick={handleHunt}
          >
            Охота <span class="btn-hunt-cost">🎫1</span>
          </button>

          <button class="btn-side btn-raid" onClick={handleRaid}>
            <span class="btn-side-icon">🏆</span>
            Рейд
          </button>
        </div>

        {/* Инфо о билетах */}
        <div class="ticket-info">
          {tickets.count}/{tickets.maxTickets}
          {regenTime && (
            <span class="ticket-regen"> (+1 через {regenTime})</span>
          )}
        </div>

        {/* Рекламные награды */}
        {data.rewardedAds && data.rewardedAds.claimsToday < data.rewardedAds.maxPerDay && (
          <div class="rewarded-buttons">
            <button
              class="btn-rewarded"
              disabled={loading}
              onClick={() => handleRewardedAd('ticket')}
            >
              🎬 +1 билет
            </button>
            <button
              class="btn-rewarded"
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
      </div>

      {/* Dev-панель (только Standalone) */}
      {__PLATFORM__ === 'standalone' && (
        <div style={{
          margin: '0 16px 16px', padding: '12px', background: 'rgba(250,204,21,0.1)',
          border: '1px solid rgba(250,204,21,0.3)', borderRadius: '8px', position: 'relative', zIndex: 1,
        }}>
          <div style={{ fontSize: '11px', color: '#facc15', marginBottom: '8px' }}>
            DEV: Standalone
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
            }}>500г</button>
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
