// Экран авторизации — Surprise Arena
// Отображается при первом визите или отсутствии токена.
// Поддерживает гостевой вход и авторизацию через платформу.

import { signal } from '@preact/signals'
import { useEffect, useCallback } from 'preact/hooks'
import { injectStyles } from '../utils/injectStyles'
import {
  profileData,
  authToken as authTokenSignal,
  isAuthenticated,
  navigateTo,
} from '../signals/gameState'
import { metaClient, authToken } from '../../api/metaClient'
import { platformManager } from '../../platform/PlatformManager'

// ---------------------------------------------------------------------------
// Локальное состояние экрана
// ---------------------------------------------------------------------------

/** Флаг загрузки (локальный для экрана авторизации) */
const authLoading = signal(false)

/** Ошибка авторизации */
const authError = signal<string | null>(null)

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'auth-screen-styles'

const styles = `
  .auth-screen {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0e17 0%, #111827 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 24px;
    box-sizing: border-box;
  }

  .auth-logo {
    font-size: 64px;
    margin-bottom: 12px;
    user-select: none;
  }

  .auth-title {
    font-size: 28px;
    font-weight: 800;
    color: #e6f3ff;
    margin: 0 0 32px;
    text-align: center;
  }

  .auth-buttons {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
    max-width: 320px;
  }

  .auth-btn {
    padding: 14px 20px;
    border: none;
    border-radius: 12px;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    transition: opacity 150ms, transform 100ms;
    text-align: center;
  }

  .auth-btn:active {
    transform: scale(0.97);
  }

  .auth-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    transform: none;
  }

  .auth-btn-platform {
    background: linear-gradient(135deg, #2563eb, #3b82f6);
    color: #fff;
  }

  .auth-btn-guest {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.15);
    color: #94a3b8;
  }

  .auth-guest-warning {
    max-width: 320px;
    margin-top: 16px;
    padding: 12px 16px;
    background: rgba(251, 191, 36, 0.08);
    border: 1px solid rgba(251, 191, 36, 0.2);
    border-radius: 8px;
    font-size: 12px;
    color: #fbbf24;
    line-height: 1.5;
    text-align: center;
  }

  .auth-error {
    max-width: 320px;
    margin-top: 12px;
    padding: 10px 14px;
    background: rgba(220, 38, 38, 0.15);
    border: 1px solid rgba(220, 38, 38, 0.3);
    border-radius: 8px;
    font-size: 13px;
    color: #fca5a5;
    text-align: center;
  }

  .auth-spinner {
    margin-top: 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }

  .auth-spinner-ring {
    width: 36px;
    height: 36px;
    border: 3px solid rgba(255, 255, 255, 0.1);
    border-top-color: #60a5fa;
    border-radius: 50%;
    animation: authSpin 800ms linear infinite;
  }

  .auth-spinner-text {
    font-size: 14px;
    color: #94a3b8;
  }

  @keyframes authSpin {
    to { transform: rotate(360deg); }
  }
`

// ---------------------------------------------------------------------------
// Хелперы
// ---------------------------------------------------------------------------

/** Сохранить токен в localStorage и сигналы */
function saveToken(token: string): void {
  localStorage.setItem('sa_token', token)
  authToken.value = token
  authTokenSignal.value = token
  isAuthenticated.value = true
}

/** Загрузить bootstrap-данные после успешной авторизации */
async function fetchBootstrapAndNavigate(): Promise<void> {
  const data = await metaClient.bootstrap()
  profileData.value = data
  navigateTo('main')
}

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function AuthScreen() {
  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Вход через платформу
  const handlePlatformLogin = useCallback(async () => {
    if (authLoading.value) return
    authLoading.value = true
    authError.value = null

    try {
      const adapter = platformManager.getAdapter()
      // Вызываем интерактивную авторизацию, если доступна
      if (adapter.requestAuth) {
        const ok = await adapter.requestAuth()
        if (!ok) {
          authError.value = 'Авторизация отклонена платформой'
          return
        }
      }

      // Получаем credentials с платформы
      const creds = await adapter.getCredentials()
      const result = await metaClient.platformLogin(
        creds.platformType,
        creds.platformData,
        creds.nickname,
      )

      saveToken(result.token)
      await fetchBootstrapAndNavigate()
    } catch (err) {
      authError.value = err instanceof Error
        ? err.message
        : 'Ошибка авторизации через платформу'
    } finally {
      authLoading.value = false
    }
  }, [])

  // Гостевой вход
  const handleGuestLogin = useCallback(async () => {
    if (authLoading.value) return
    authLoading.value = true
    authError.value = null

    try {
      const result = await metaClient.guestLogin()
      saveToken(result.token)
      await fetchBootstrapAndNavigate()
    } catch (err) {
      authError.value = err instanceof Error
        ? err.message
        : 'Ошибка гостевого входа'
    } finally {
      authLoading.value = false
    }
  }, [])

  const loading = authLoading.value
  const error = authError.value

  // Спиннер во время авторизации
  if (loading) {
    return (
      <div class="auth-screen">
        <div class="auth-logo">🥚</div>
        <h1 class="auth-title">Surprise Arena</h1>
        <div class="auth-spinner">
          <div class="auth-spinner-ring" />
          <span class="auth-spinner-text">Авторизация...</span>
        </div>
      </div>
    )
  }

  return (
    <div class="auth-screen">
      <div class="auth-logo">🥚</div>
      <h1 class="auth-title">Surprise Arena</h1>

      <div class="auth-buttons">
        <button
          class="auth-btn auth-btn-platform"
          onClick={handlePlatformLogin}
          disabled={loading}
        >
          Войти через платформу
        </button>

        <button
          class="auth-btn auth-btn-guest"
          onClick={handleGuestLogin}
          disabled={loading}
        >
          Играть как гость
        </button>
      </div>

      <div class="auth-guest-warning">
        Гостевой профиль привязан к браузеру.
        При очистке данных профиль будет утерян.
      </div>

      {error && (
        <div class="auth-error">{error}</div>
      )}
    </div>
  )
}
