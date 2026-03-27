// UI экспорты — Surprise Arena

// Screen Manager — управление экранами и навигацией
export {
  ScreenManager,
  registerScreen,
  registerModal,
  navigateTo,
  goBack,
  showModal,
  hideModal,
  mountScreenManager,
  unmountScreenManager,
} from './screens/ScreenManager'

// Компоненты экранов
export { MainScreen } from './components/MainScreen'
export { BattleAttackerScreen } from './components/BattleAttackerScreen'
export { BattleDefenderScreen } from './components/BattleDefenderScreen'
export { BattleResultScreen } from './components/BattleResultScreen'
export { BattleWaitScreen } from './components/BattleWaitScreen'

// Сигналы игрового состояния
export {
  currentScreen,
  activeModal,
  pushScreen,
  popScreen,
  openModal,
  closeModal,
  profileData,
  isLoading,
  errorMessage,
  authToken,
  isAuthenticated,
} from './signals/gameState'
export type { ScreenType, ModalType } from './signals/gameState'
