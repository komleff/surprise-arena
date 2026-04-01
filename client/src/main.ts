// Точка входа клиента Surprise Arena (PixiJS)
// Boot flow: загрузочный экран → проверка токена → bootstrap / auth → рендер

// Регистрация Spine-расширений для PixiJS (загрузчики атласа, скелета, рендер-пайп)
import '@pixi/spine-pixi'

import { App } from './App'
import { LoadingScene } from './scenes/LoadingScene'
import {
  profileData,
  isLoading,
  errorMessage,
  authToken as authTokenSignal,
  isAuthenticated,
  navigateTo,
} from './state/GameState'
import { authToken, ApiRequestError, metaClient } from './api/metaClient'

// ---------------------------------------------------------------------------
// Boot flow с прогрессом
// ---------------------------------------------------------------------------

/** Восстановить токен из localStorage */
function restoreToken(): boolean {
  const stored = localStorage.getItem('sa_token')
  if (stored) {
    authToken.value = stored
    authTokenSignal.value = stored
    isAuthenticated.value = true
    return true
  }
  return false
}

/** Очистить токен */
function clearToken(): void {
  localStorage.removeItem('sa_token')
  authToken.value = null
  authTokenSignal.value = null
  isAuthenticated.value = false
}

/**
 * Boot flow с обновлением прогресса на загрузочном экране:
 *   0%  — старт
 *  20%  — PixiJS инициализирован
 *  40%  — проверка токена
 *  60%  — запрос bootstrap
 *  80%  — данные получены
 * 100%  — переход на экран
 */
async function boot(app: App): Promise<void> {
  isLoading.value = true
  errorMessage.value = null

  // Даём LoadingScene один кадр на создание
  await new Promise(r => requestAnimationFrame(r))

  const loading = app.getLoadingScene() as LoadingScene | null

  const setProgress = (v: number) => {
    loading?.setProgress(v)
  }

  try {
    setProgress(0.2)
    await delay(600)

    setProgress(0.4)
    const hasToken = restoreToken()
    await delay(600)

    setProgress(0.5)
    // Искусственная задержка 3 секунды на загрузочном экране
    await delay(600)

    if (!hasToken) {
      setProgress(1.0)
      await delay(300)
      navigateTo('auth')
      console.log('[Surprise Arena] Нет токена, авторизация')
      return
    }

    // Загружаем bootstrap
    setProgress(0.6)
    try {
      const data = await metaClient.bootstrap()
      setProgress(0.8)
      profileData.value = data
      await delay(600)
      setProgress(1.0)
      await delay(600)
      navigateTo('main')
      console.log('[Surprise Arena] Boot завершён')
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        console.log('[Surprise Arena] Токен недействителен')
        clearToken()
        setProgress(1.0)
        await delay(300)
        navigateTo('auth')
      } else {
        throw err
      }
    }
  } catch (err) {
    console.error('[Surprise Arena] Ошибка boot:', err)
    errorMessage.value = err instanceof Error ? err.message : 'Не удалось подключиться'
    setProgress(1.0)
    await delay(300)
    navigateTo('auth')
  } finally {
    isLoading.value = false
  }
}

function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms))
}

// ---------------------------------------------------------------------------
// Запуск
// ---------------------------------------------------------------------------

async function start(): Promise<void> {
  console.log('[Surprise Arena] Клиент PixiJS загружен')

  const container = document.getElementById('app')
  if (!container) {
    console.error('[Surprise Arena] Контейнер #app не найден')
    return
  }

  const app = new App()
  await app.init(container)

  // Запускаем boot flow с прогрессом
  boot(app)
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start)
} else {
  start()
}
