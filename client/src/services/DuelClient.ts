// Клиент Colyseus для боевых комнат (DuelRoom)
// Управляет WebSocket-соединением и обновляет сигналы состояния боя

import { Client, Room } from 'colyseus.js'
import { signal } from '@preact/signals'
import {
  DuelPhase,
  Action,
  DUEL_MSG,
} from '@surprise-arena/shared'
import type {
  DuelSnapshot,
  DuelMsg_PhaseChange,
  DuelMsg_TargetInfo,
  DuelMsg_AttackerChosen,
  DuelMsg_DefenderChosen,
  DuelMsg_Result,
  DuelMsg_Error,
  DuelMsg_AutoAction,
} from '@surprise-arena/shared'

// ---------------------------------------------------------------------------
// Сигналы состояния боя — обновляются из сообщений сервера
// ---------------------------------------------------------------------------

/** Текущая фаза боя */
export const duelPhase = signal<DuelPhase>(DuelPhase.Created)

/** Снимок результата боя (null до получения RESULT) */
export const duelResult = signal<DuelSnapshot | null>(null)

/** Информация о цели (противнике) */
export const targetInfo = signal<DuelMsg_TargetInfo | null>(null)

/** Таймаут текущей фазы (мс) */
export const timeoutMs = signal<number>(0)

/** Выбор нападающего (для отображения на экране ожидания) */
export const attackerAction = signal<Action | null>(null)

/** Выбор защищающегося (для уведомления нападающему) */
export const defenderAction = signal<Action | null>(null)

/** Ошибка в ходе боя */
export const duelError = signal<string | null>(null)

/** Автоматическое действие (таймаут / оффлайн) */
export const autoAction = signal<DuelMsg_AutoAction | null>(null)

// ---------------------------------------------------------------------------
// Внутреннее состояние соединения
// ---------------------------------------------------------------------------

let client: Client | null = null
let room: Room | null = null

// ---------------------------------------------------------------------------
// Публичный API
// ---------------------------------------------------------------------------

/**
 * Подключиться к боевой комнате по roomId и токену.
 * Устанавливает обработчики всех серверных сообщений.
 */
export async function connect(duelId: string, joinToken: string): Promise<void> {
  // Закрываем предыдущую комнату если осталась (защита от двойного вызова)
  disconnect()
  // Сброс предыдущего состояния
  resetSignals()

  // Определяем адрес Colyseus — протокол ws/wss в зависимости от страницы
  // В production WS проксируется через nginx /ws/, в dev — напрямую на порт 2567
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
  const wsUrl = import.meta.env.VITE_COLYSEUS_URL
    || (import.meta.env.DEV
      ? `${protocol}://${window.location.hostname}:${import.meta.env.VITE_COLYSEUS_PORT || '2567'}`
      : `${protocol}://${window.location.host}/ws/`)

  client = new Client(wsUrl)
  // Создаём комнату с joinToken для верификации (FR-ebc)
  room = await client.create('duel', { duelId, joinToken })

  // --- Обработчики серверных сообщений ---

  room.onMessage(DUEL_MSG.PHASE_CHANGE, (data: DuelMsg_PhaseChange) => {
    duelPhase.value = data.phase
    if (data.timeoutMs !== undefined) {
      timeoutMs.value = data.timeoutMs
    }
  })

  room.onMessage(DUEL_MSG.TARGET_INFO, (data: DuelMsg_TargetInfo) => {
    targetInfo.value = data
  })

  room.onMessage(DUEL_MSG.ATTACKER_CHOSEN, (data: DuelMsg_AttackerChosen) => {
    attackerAction.value = data.action
  })

  room.onMessage(DUEL_MSG.DEFENDER_CHOSEN, (data: DuelMsg_DefenderChosen) => {
    defenderAction.value = data.action
  })

  room.onMessage(DUEL_MSG.RESULT, (data: DuelMsg_Result) => {
    console.log('[DuelClient] Получен RESULT:', data.outcomeType)
    duelResult.value = data
  })

  // Логируем ВСЕ входящие сообщения для отладки (только в dev-режиме)
  if (import.meta.env.DEV) {
    room.onMessage('*', (type: any) => {
      console.log('[DuelClient] MSG:', type)
    })
  }

  room.onMessage(DUEL_MSG.ERROR, (data: DuelMsg_Error) => {
    duelError.value = data.message
    console.error('[DuelClient] Ошибка:', data.code, data.message)
  })

  room.onMessage(DUEL_MSG.AUTO_ACTION, (data: DuelMsg_AutoAction) => {
    autoAction.value = data
  })

  // Обработка отключения
  room.onLeave((code) => {
    console.log('[DuelClient] Отключён от комнаты, код:', code)
    if (!duelResult.value && !duelError.value) {
      duelError.value = 'Соединение с боем прервано'
    }
    room = null
  })
}

/** Отправить выбор нападающего (attack или flee) */
export function sendAttackerChoice(action: Action): void {
  if (!room) {
    console.warn('[DuelClient] Нет подключения к комнате')
    return
  }
  attackerAction.value = action
  room.send(DUEL_MSG.ATTACKER_CHOICE, { action })
}

/** Отправить выбор защищающегося (defend или attack) */
export function sendDefenderChoice(action: Action): void {
  if (!room) {
    console.warn('[DuelClient] Нет подключения к комнате')
    return
  }
  room.send(DUEL_MSG.DEFENDER_CHOICE, { action })
}

/** Пропустить анимацию */
export function sendSkip(): void {
  if (!room) return
  room.send(DUEL_MSG.SKIP, {})
}

/** Отключиться от боевой комнаты */
export function disconnect(): void {
  if (room) {
    room.leave()
    room = null
  }
  client = null
}

/** Проверка наличия активного соединения */
export function isConnected(): boolean {
  return room !== null
}

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

/** Сброс всех сигналов в начальное состояние */
function resetSignals(): void {
  duelPhase.value = DuelPhase.Created
  duelResult.value = null
  targetInfo.value = null
  timeoutMs.value = 0
  attackerAction.value = null
  defenderAction.value = null
  duelError.value = null
  autoAction.value = null
}
