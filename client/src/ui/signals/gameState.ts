// Сигналы игрового состояния — Surprise Arena
// Навигация, данные профиля, статус загрузки, авторизация

import { signal } from '@preact/signals'
import type { BootstrapResponse } from '@surprise-arena/shared'

// Типы экранов Surprise Arena
export type ScreenType =
  | 'main'
  | 'hunt-search'
  | 'battle-attacker'
  | 'battle-wait'
  | 'battle-defender'
  | 'battle-result'
  | 'leaderboard'
  | 'journal'
  | 'collection'
  | 'hide'
  | 'profile'
  | 'profile-other'
  | 'shop'
  | 'auth'

export type ModalType =
  | 'shield-remove'
  | 'ad-offer'
  | 'confirm'

// Сигналы навигации
export const currentScreen = signal<ScreenType>('main')
export const activeModal = signal<ModalType | null>(null)
const screenStack = signal<ScreenType[]>([])

export function pushScreen(screen: ScreenType): void {
  screenStack.value = [...screenStack.value, currentScreen.value]
  currentScreen.value = screen
}

export function popScreen(): ScreenType | null {
  const stack = screenStack.value
  if (stack.length === 0) return null
  const prev = stack[stack.length - 1]
  screenStack.value = stack.slice(0, -1)
  currentScreen.value = prev
  return prev
}

export function openModal(modal: ModalType): void {
  activeModal.value = modal
}

export function closeModal(): void {
  activeModal.value = null
}

export function navigateTo(screen: ScreenType): void {
  screenStack.value = []
  currentScreen.value = screen
}

// ---------------------------------------------------------------------------
// Данные игрового состояния
// ---------------------------------------------------------------------------

/** Данные профиля из bootstrap */
export const profileData = signal<BootstrapResponse | null>(null)

/** Состояние загрузки (сетевые запросы) */
export const isLoading = signal(false)

/** Текст ошибки (null — ошибки нет) */
export const errorMessage = signal<string | null>(null)

/** Токен авторизации */
export const authToken = signal<string | null>(null)

/** Флаг авторизации */
export const isAuthenticated = signal(false)

/** ID выбранного профиля для экрана profile-other */
export const selectedProfileId = signal<string | null>(null)
