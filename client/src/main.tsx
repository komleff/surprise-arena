// Точка входа клиента Surprise Arena
// Boot flow: авторизация → bootstrap → рендер UI

import {
  profileData,
  isLoading,
  errorMessage,
  authToken as authTokenSignal,
  isAuthenticated,
} from './ui/signals/gameState'
import { authToken } from './api/metaClient'
import { metaClient } from './api/metaClient'
import { registerScreen, mountScreenManager } from './ui/screens/ScreenManager'
import { MainScreen } from './ui/components/MainScreen'
import { BattleAttackerScreen } from './ui/components/BattleAttackerScreen'
import { BattleDefenderScreen } from './ui/components/BattleDefenderScreen'
import { BattleResultScreen } from './ui/components/BattleResultScreen'
import { BattleWaitScreen } from './ui/components/BattleWaitScreen'
import { LeaderboardScreen } from './ui/components/LeaderboardScreen'
import { JournalScreen } from './ui/components/JournalScreen'
import { CollectionScreen } from './ui/components/CollectionScreen'
import { HideScreen } from './ui/components/HideScreen'
import { ProfileScreen } from './ui/components/ProfileScreen'
import { ShopScreen } from './ui/components/ShopScreen'
import { MatchSearchScreen } from './ui/components/MatchSearchScreen'

// ---------------------------------------------------------------------------
// Регистрация экранов
// ---------------------------------------------------------------------------

function registerScreens(): void {
  registerScreen({
    id: 'main',
    component: () => <MainScreen />,
    title: 'Главный экран',
  })

  registerScreen({
    id: 'battle-attacker',
    component: () => <BattleAttackerScreen />,
    title: 'Атака',
  })

  registerScreen({
    id: 'battle-defender',
    component: () => <BattleDefenderScreen />,
    title: 'Защита',
  })

  registerScreen({
    id: 'battle-result',
    component: () => <BattleResultScreen />,
    title: 'Результат',
  })

  registerScreen({
    id: 'battle-wait',
    component: () => <BattleWaitScreen />,
    title: 'Ожидание',
  })

  registerScreen({
    id: 'leaderboard',
    component: () => <LeaderboardScreen />,
    title: 'Рейтинг',
  })

  registerScreen({
    id: 'journal',
    component: () => <JournalScreen />,
    title: 'Журнал',
  })

  registerScreen({
    id: 'collection',
    component: () => <CollectionScreen />,
    title: 'Коллекция',
  })

  registerScreen({
    id: 'hide',
    component: () => <HideScreen />,
    title: 'Укрытие',
  })

  registerScreen({
    id: 'profile',
    component: () => <ProfileScreen />,
    title: 'Профиль',
  })

  registerScreen({
    id: 'profile-other',
    component: () => <ProfileScreen profileId="other" />,
    title: 'Профиль игрока',
  })

  registerScreen({
    id: 'shop',
    component: () => <ShopScreen />,
    title: 'Магазин',
  })

  registerScreen({
    id: 'hunt-search',
    component: () => <MatchSearchScreen />,
    title: 'Поиск соперника',
  })
}

// ---------------------------------------------------------------------------
// Boot flow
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

/** Сохранить токен в localStorage и сигналы */
function saveToken(token: string): void {
  localStorage.setItem('sa_token', token)
  authToken.value = token
  authTokenSignal.value = token
  isAuthenticated.value = true
}

/** Гостевой вход */
async function guestLogin(): Promise<void> {
  const result = await metaClient.guestLogin()
  saveToken(result.token)
}

/** Загрузить данные bootstrap */
async function fetchBootstrap(): Promise<void> {
  const data = await metaClient.bootstrap()
  profileData.value = data
}

/** Основной boot flow */
async function boot(): Promise<void> {
  isLoading.value = true
  errorMessage.value = null

  try {
    // 1. Восстанавливаем токен или логинимся как гость
    const hasToken = restoreToken()
    if (!hasToken) {
      await guestLogin()
    }

    // 2. Загружаем данные профиля
    await fetchBootstrap()

    console.log('[Surprise Arena] Boot завершён')
  } catch (err) {
    console.error('[Surprise Arena] Ошибка boot:', err)

    // Если токен был из localStorage и протух — пробуем гостевой вход
    if (restoreToken()) {
      try {
        localStorage.removeItem('sa_token')
        authToken.value = null
        authTokenSignal.value = null
        isAuthenticated.value = false
        await guestLogin()
        await fetchBootstrap()
        console.log('[Surprise Arena] Boot завершён после повторного входа')
      } catch (retryErr) {
        errorMessage.value = retryErr instanceof Error
          ? retryErr.message
          : 'Не удалось подключиться'
      }
    } else {
      errorMessage.value = err instanceof Error
        ? err.message
        : 'Не удалось подключиться'
    }
  } finally {
    isLoading.value = false
  }
}

// ---------------------------------------------------------------------------
// Запуск
// ---------------------------------------------------------------------------

function start(): void {
  console.log('[Surprise Arena] Клиент загружен')

  // Регистрируем экраны
  registerScreens()

  // Монтируем UI
  const container = document.getElementById('app')
  if (container) {
    mountScreenManager(container)
  } else {
    console.error('[Surprise Arena] Контейнер #app не найден')
  }

  // Запускаем boot flow
  boot()
}

// Запуск при загрузке страницы
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start)
} else {
  start()
}
