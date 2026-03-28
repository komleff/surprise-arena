// Точка входа клиента Surprise Arena
// Boot flow: проверка токена → bootstrap / auth screen → рендер UI

import {
  profileData,
  isLoading,
  errorMessage,
  authToken as authTokenSignal,
  isAuthenticated,
  navigateTo,
} from './ui/signals/gameState'
import { authToken, ApiRequestError } from './api/metaClient'
import { metaClient } from './api/metaClient'
import { registerScreen, registerModal, mountScreenManager } from './ui/screens/ScreenManager'
import { MainScreen } from './ui/components/MainScreen'
import { AuthScreen } from './ui/components/AuthScreen'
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
import { ShieldConfirmModal } from './ui/components/ShieldConfirmModal'

// ---------------------------------------------------------------------------
// Регистрация экранов
// ---------------------------------------------------------------------------

function registerScreens(): void {
  registerScreen({
    id: 'auth',
    component: () => <AuthScreen />,
    title: 'Авторизация',
  })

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
    component: () => <ProfileScreen />,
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

/** Восстановить токен из localStorage в сигналы (без валидации) */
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

/** Очистить токен из localStorage и сигналов */
function clearToken(): void {
  localStorage.removeItem('sa_token')
  authToken.value = null
  authTokenSignal.value = null
  isAuthenticated.value = false
}

/** Показать экран авторизации */
function showAuthScreen(): void {
  navigateTo('auth')
}

/** Загрузить данные bootstrap и перейти на главный экран */
async function fetchBootstrapAndNavigate(): Promise<void> {
  const data = await metaClient.bootstrap()
  profileData.value = data
  navigateTo('main')
}

/**
 * Основной boot flow:
 * 1. Проверяем localStorage на наличие токена
 * 2. Если токен есть → пробуем bootstrap → при 401 → auth screen
 * 3. Если токена нет → auth screen
 */
async function boot(): Promise<void> {
  isLoading.value = true
  errorMessage.value = null

  try {
    const hasToken = restoreToken()

    if (!hasToken) {
      // Нет сохранённого токена — показываем экран авторизации
      showAuthScreen()
      console.log('[Surprise Arena] Нет токена, показываем экран авторизации')
      return
    }

    // Токен найден — пробуем загрузить bootstrap
    try {
      await fetchBootstrapAndNavigate()
      console.log('[Surprise Arena] Boot завершён')
    } catch (err) {
      // Если 401 — токен протух, показываем экран авторизации
      if (err instanceof ApiRequestError && err.status === 401) {
        console.log('[Surprise Arena] Токен недействителен, показываем авторизацию')
        clearToken()
        showAuthScreen()
      } else {
        // Другая ошибка — показываем сообщение, но не ломаем boot
        throw err
      }
    }
  } catch (err) {
    console.error('[Surprise Arena] Ошибка boot:', err)
    errorMessage.value = err instanceof Error
      ? err.message
      : 'Не удалось подключиться'
    // При критической ошибке тоже показываем auth screen
    showAuthScreen()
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

  // Регистрируем модальные окна
  registerModal({
    id: 'shield-remove',
    component: () => <ShieldConfirmModal />,
    title: 'Щит лидера',
    closable: true,
    size: 'small',
  })

  // Монтируем UI (начальный экран — auth, переключится после boot)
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
