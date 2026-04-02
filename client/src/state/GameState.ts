// Реактивное состояние игры — Surprise Arena (PixiJS)
// Замена @preact/signals на простой EventEmitter-паттерн

import type { BootstrapResponse } from '@surprise-arena/shared'

// Типы экранов
export type ScreenType =
  | 'loading'
  | 'main'
  | 'hunt-search'
  | 'battle-attacker'
  | 'battle-wait'
  | 'battle-defender'
  | 'battle-result'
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

export type OverlayType =
  | 'leaderboard'
  | 'shelter'

type Listener = () => void

/**
 * Простой реактивный сигнал с подписками.
 * Замена @preact/signals для PixiJS-клиента.
 */
export class Signal<T> {
  private _value: T
  private listeners: Set<Listener> = new Set()

  constructor(initial: T) {
    this._value = initial
  }

  get value(): T { return this._value }

  set value(v: T) {
    if (this._value === v) return
    this._value = v
    this.listeners.forEach(fn => fn())
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
}

// Навигация
export const currentScreen = new Signal<ScreenType>('loading')
export const activeModal = new Signal<ModalType | null>(null)
const screenStack = new Signal<ScreenType[]>([])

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

// Оверлеи (полноэкранные всплывающие панели с размытием фона)
export const activeOverlay = new Signal<OverlayType | null>(null)

export function showOverlay(overlay: OverlayType): void {
  activeOverlay.value = overlay
}

export function hideOverlay(): void {
  activeOverlay.value = null
}

export function navigateTo(screen: ScreenType): void {
  screenStack.value = []
  currentScreen.value = screen
}

// Данные
export const profileData = new Signal<BootstrapResponse | null>(null)
export const isLoading = new Signal(false)
export const errorMessage = new Signal<string | null>(null)
export const authToken = new Signal<string | null>(null)
export const isAuthenticated = new Signal(false)
export const selectedProfileId = new Signal<string | null>(null)

// Глобальная ссылка на ConfirmDialog (устанавливается в App.ts)
import type { ConfirmDialog } from '../ui/ConfirmDialog'
let _confirmDialog: ConfirmDialog | null = null
export function setConfirmDialog(dialog: ConfirmDialog): void {
  _confirmDialog = dialog
}
export function getConfirmDialog(): ConfirmDialog | null {
  return _confirmDialog
}
