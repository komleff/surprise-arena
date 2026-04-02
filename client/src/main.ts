// Точка входа клиента Surprise Arena (PixiJS)
// Boot flow: загрузочный экран → предзагрузка ассетов → проверка токена → bootstrap / auth → рендер

// Регистрация Spine-расширений для PixiJS (загрузчики атласа, скелета, рендер-пайп)
import '@pixi/spine-pixi'

import { Assets } from 'pixi.js'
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
import { LOADING_SCENE_ASSETS, ALL_GAME_ASSETS } from './assets/manifest'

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
 * Предзагрузка всех игровых ассетов с обновлением прогресса.
 * Прогресс 0.05..0.80 отведён под ассеты.
 */
async function preloadAssets(setProgress: (v: number) => void): Promise<void> {
  const total = ALL_GAME_ASSETS.length
  if (total === 0) return

  const ASSET_START = 0.05
  const ASSET_END = 0.80

  let loaded = 0
  const promises = ALL_GAME_ASSETS.map(async (url) => {
    try {
      await Assets.load(url)
    } catch (err) {
      console.warn('[Preload] Не удалось загрузить:', url, err)
    }
    loaded++
    setProgress(ASSET_START + (ASSET_END - ASSET_START) * (loaded / total))
  })

  await Promise.all(promises)
}

/**
 * Boot flow с обновлением прогресса на загрузочном экране:
 *   0–5%   — старт
 *   5–80%  — предзагрузка всех ассетов
 *  80–85%  — проверка токена
 *  85–95%  — запрос bootstrap
 *  95–100% — переход на экран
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
    setProgress(0.05)

    // Предзагрузка всех игровых ассетов
    await preloadAssets(setProgress)

    setProgress(0.82)
    const hasToken = restoreToken()
    await delay(300)

    if (!hasToken) {
      setProgress(1.0)
      await delay(300)
      navigateTo('auth')
      console.log('[Surprise Arena] Нет токена, авторизация')
      return
    }

    // Загружаем bootstrap
    setProgress(0.85)
    try {
      const data = await metaClient.bootstrap()
      setProgress(0.95)
      profileData.value = data
      await delay(300)
      setProgress(1.0)
      await delay(300)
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

  // Сначала грузим ассеты loading-сцены и шрифт (до инициализации приложения)
  const font = new FontFace('Lilita One Rus', "url('/fonts/lilitaonerus.ttf')")
  document.fonts.add(font)
  await Promise.all([
    Assets.load(LOADING_SCENE_ASSETS),
    font.load(),
  ])

  const app = new App()
  await app.init(container)

  // Запускаем boot flow с прогрессом (остальные ассеты грузятся на loading scene)
  boot(app)
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start)
} else {
  start()
}
