// ============================================================================
// DuelRoom — Colyseus-комната боя (Архитектура 6.1–6.2)
// Транспорт сообщений с фазовой машиной, без тиковой симуляции.
// ============================================================================

import { Room, Client, matchMaker, Delayed } from 'colyseus'
import {
  Action,
  DuelPhase,
  DuelMode,
  League,
  DUEL_MSG,
} from '@surprise-arena/shared'
import type {
  DuelMsg_AttackerChoice,
  DuelMsg_DefenderChoice,
  DuelMsg_PhaseChange,
  DuelMsg_TargetInfo,
  DuelMsg_AttackerChosen,
  DuelMsg_DefenderChosen,
  DuelMsg_AutoAction,
  DuelMsg_Error,
} from '@surprise-arena/shared'
import { resolve as resolveOutcome } from '../meta/services/DuelResolver'
import type { DuelConfig, DuelInput, DuelOutcome } from '../meta/services/DuelResolver'
import { runtimeConfig } from '../config/ConfigLoader'

// ---------------------------------------------------------------------------
// Параметры создания комнаты (передаются из DuelCoordinator)
// ---------------------------------------------------------------------------

/** Опции при создании DuelRoom */
export interface DuelRoomOptions {
  duelId: string
  attackerId: string
  defenderId: string | null
  attackerWeight: number
  defenderWeight: number
  attackerLeague: League
  defenderLeague: League
  isBotDefender: boolean
  mode: DuelMode
  config: DuelConfig
}

// ---------------------------------------------------------------------------
// Внутреннее состояние комнаты (не Schema — синхронизация не нужна)
// ---------------------------------------------------------------------------

interface DuelRoomState {
  phase: DuelPhase
  attackerAction: Action | null
  defenderAction: Action | null
}

// ---------------------------------------------------------------------------
// Константы таймеров
// ---------------------------------------------------------------------------

/** Задержка перед закрытием комнаты после результата (мс) */
const CLOSE_DELAY_MS = 2_000

// ---------------------------------------------------------------------------
// DuelRoom
// ---------------------------------------------------------------------------

export class DuelRoom extends Room {
  /** Параметры боя, зафиксированные при создании */
  private opts!: DuelRoomOptions
  /** Внутреннее состояние фазовой машины */
  private duelState!: DuelRoomState
  /** Текущий активный таймер (для отмены при досрочном действии) */
  private activeTimer: Delayed | null = null
  /** Идентификатор сессии нападающего */
  private attackerSessionId: string | null = null
  /** Идентификатор сессии защищающегося */
  private defenderSessionId: string | null = null

  // -------------------------------------------------------------------------
  // Жизненный цикл Colyseus
  // -------------------------------------------------------------------------

  onCreate(options: DuelRoomOptions): void {
    console.log(`[DuelRoom] onCreate: duelId=${options.duelId}, bot=${options.isBotDefender}`)
    this.opts = options
    this.maxClients = 2

    this.duelState = {
      phase: DuelPhase.Created,
      attackerAction: null,
      defenderAction: null,
    }

    // Отключаем автоматическую синхронизацию состояния (не нужна)
    this.setPatchRate(null)

    this.registerMessageHandlers()

    // НЕ lock() и НЕ startAttackerChoice() здесь —
    // ждём подключения нападающего в onJoin()
  }

  onJoin(client: Client): void {
    console.log(`[DuelRoom] onJoin: sessionId=${client.sessionId}, hasAttacker=${!!this.attackerSessionId}`)
    // Первый подключённый — нападающий, второй — защищающийся
    if (!this.attackerSessionId) {
      this.attackerSessionId = client.sessionId

      // Отправляем нападающему информацию о цели (защищающемся)
      const targetInfo: DuelMsg_TargetInfo = {
        id: this.opts.defenderId ?? undefined,
        displayName: this.opts.isBotDefender ? 'Бот' : (this.opts.defenderId ?? 'Защитник'),
        weight: this.opts.defenderWeight,
        league: this.opts.defenderLeague,
        isBot: this.opts.isBotDefender,
      }
      this.send(client, DUEL_MSG.TARGET_INFO, targetInfo)

      // Начинаем фазу выбора нападающего только после подключения
      this.setPhase(DuelPhase.AttackerChoice)
    } else if (!this.defenderSessionId) {
      this.defenderSessionId = client.sessionId

      // Отправляем защищающемуся информацию о нападающем
      const targetInfo: DuelMsg_TargetInfo = {
        id: this.opts.attackerId,
        displayName: this.opts.attackerId,
        weight: this.opts.attackerWeight,
        league: this.opts.attackerLeague,
        isBot: false,
      }
      this.send(client, DUEL_MSG.TARGET_INFO, targetInfo)
    }
  }

  onLeave(client: Client, consented?: boolean): void {
    // Если нападающий отключился до завершения боя — авто-flee
    if (
      client.sessionId === this.attackerSessionId &&
      this.duelState.phase === DuelPhase.AttackerChoice
    ) {
      this.handleAutoFlee('offline')
    }
    // Если защищающийся отключился до завершения — авто-defend
    if (
      client.sessionId === this.defenderSessionId &&
      this.duelState.phase === DuelPhase.DefenderChoice
    ) {
      this.handleAutoDefend('offline')
    }
  }

  onDispose(): void {
    this.clearActiveTimer()
  }

  // -------------------------------------------------------------------------
  // Регистрация обработчиков сообщений
  // -------------------------------------------------------------------------

  private registerMessageHandlers(): void {
    // Выбор нападающего
    this.onMessage(DUEL_MSG.ATTACKER_CHOICE, (client, message: DuelMsg_AttackerChoice) => {
      if (client.sessionId !== this.attackerSessionId) {
        this.sendError(client, 'NOT_ATTACKER', 'Только нападающий может отправить этот выбор')
        return
      }
      if (this.duelState.phase !== DuelPhase.AttackerChoice) {
        this.sendError(client, 'WRONG_PHASE', 'Сейчас не фаза выбора нападающего')
        return
      }
      if (message.action !== Action.Attack && message.action !== Action.Flee) {
        this.sendError(client, 'INVALID_ACTION', 'Нападающий может выбрать attack или flee')
        return
      }
      this.handleAttackerChoice(message.action)
    })

    // Выбор защищающегося
    this.onMessage(DUEL_MSG.DEFENDER_CHOICE, (client, message: DuelMsg_DefenderChoice) => {
      if (client.sessionId !== this.defenderSessionId) {
        this.sendError(client, 'NOT_DEFENDER', 'Только защищающийся может отправить этот выбор')
        return
      }
      if (this.duelState.phase !== DuelPhase.DefenderChoice) {
        this.sendError(client, 'WRONG_PHASE', 'Сейчас не фаза выбора защищающегося')
        return
      }
      if (message.action !== Action.Defend && message.action !== Action.Attack) {
        this.sendError(client, 'INVALID_ACTION', 'Защищающийся может выбрать defend или attack')
        return
      }
      this.handleDefenderChoice(message.action)
    })

    // Защищающийся подключился к комнате
    this.onMessage(DUEL_MSG.DEFENDER_CONNECT, (client) => {
      if (this.duelState.phase !== DuelPhase.DefenderWaitConnect) return
      if (client.sessionId === this.defenderSessionId) {
        // Защищающийся готов — переходим к выбору
        this.setPhase(DuelPhase.DefenderChoice)
      }
    })

    // Пропуск анимации — просто подтверждаем получение
    this.onMessage(DUEL_MSG.SKIP, () => {
      // Ничего не делаем — клиент может пропустить анимацию
    })
  }

  // -------------------------------------------------------------------------
  // Фазовая машина
  // -------------------------------------------------------------------------

  /** Установить новую фазу и уведомить всех подключённых клиентов */
  private setPhase(phase: DuelPhase, timeoutMs?: number): void {
    this.duelState.phase = phase
    this.clearActiveTimer()

    const msg: DuelMsg_PhaseChange = { phase }
    if (timeoutMs !== undefined) {
      msg.timeoutMs = timeoutMs
    }
    this.broadcast(DUEL_MSG.PHASE_CHANGE, msg)

    // Запуск логики фазы
    switch (phase) {
      case DuelPhase.AttackerChoice:
        this.startAttackerChoice()
        break
      case DuelPhase.DefenderWaitConnect:
        this.startDefenderWaitConnect()
        break
      case DuelPhase.DefenderChoice:
        this.startDefenderChoice()
        break
      case DuelPhase.Resolving:
        this.doResolve()
        break
      case DuelPhase.Resolved:
        this.startClosingCountdown()
        break
      case DuelPhase.Closing:
        this.disconnect()
        break
    }
  }

  // -------------------------------------------------------------------------
  // Фаза: attacker_choice (15 сек)
  // -------------------------------------------------------------------------

  private startAttackerChoice(): void {
    // Таймаут из конфига (секунды → миллисекунды)
    const timeoutMs = this.opts.config.attackerChoiceTimeout * 1000
    this.activeTimer = this.clock.setTimeout(() => {
      // Таймаут — автоматический побег
      this.handleAutoFlee('timeout')
    }, timeoutMs)
  }

  /** Обработка выбора нападающего */
  private handleAttackerChoice(action: Action.Attack | Action.Flee): void {
    this.duelState.attackerAction = action
    this.clearActiveTimer()

    // Уведомляем подключённых клиентов о выборе нападающего
    const chosenMsg: DuelMsg_AttackerChosen = { action }
    this.broadcast(DUEL_MSG.ATTACKER_CHOSEN, chosenMsg)

    if (action === Action.Flee) {
      // Побег: если бот — автоматическая защита и сразу в resolving
      if (this.opts.isBotDefender) {
        this.duelState.defenderAction = Action.Defend
        this.setPhase(DuelPhase.Resolving)
      } else {
        // Против реального игрока: авто-defend (защищающийся не уведомляется при flee)
        // Согласно Арх. 7.1: flee vs defend — побег успешен, flee vs attack — перехват
        // Но при flee защищающийся не подключается (Арх. 6.2 шаг 3)
        this.duelState.defenderAction = Action.Defend
        this.setPhase(DuelPhase.Resolving)
      }
    } else {
      // Атака — переходим к подключению защищающегося
      this.setPhase(DuelPhase.DefenderWaitConnect)
    }
  }

  /** Авто-flee по таймауту или отключению нападающего */
  private handleAutoFlee(reason: 'timeout' | 'offline' = 'timeout'): void {
    this.duelState.attackerAction = Action.Flee
    this.clearActiveTimer()

    // Уведомляем об автоматическом действии
    const autoMsg: DuelMsg_AutoAction = {
      side: 'attacker',
      action: Action.Flee,
      reason,
    }
    this.broadcast(DUEL_MSG.AUTO_ACTION, autoMsg)

    // При авто-flee защищающийся не уведомляется — авто-defend (Арх. 6.2 шаг 3)
    this.duelState.defenderAction = Action.Defend
    this.setPhase(DuelPhase.Resolving)
  }

  // -------------------------------------------------------------------------
  // Фаза: defender_wait_connect
  // -------------------------------------------------------------------------

  private startDefenderWaitConnect(): void {
    // Если бот — сразу авто-defend и в resolving
    if (this.opts.isBotDefender) {
      this.duelState.defenderAction = Action.Defend
      this.broadcastAutoAction('defender', Action.Defend, 'offline')
      this.setPhase(DuelPhase.Resolving)
      return
    }

    // Если защищающийся уже подключён — сразу в фазу выбора
    if (this.defenderSessionId) {
      this.setPhase(DuelPhase.DefenderChoice)
      return
    }

    // Попытка зарезервировать место для защищающегося
    // Реальный защищающийся должен подключиться через push-уведомление
    // Даём 10 секунд на подключение, иначе — авто-defend
    this.activeTimer = this.clock.setTimeout(() => {
      // Защищающийся не подключился — авто-defend
      this.handleAutoDefend('offline')
    }, 10_000)
  }

  // -------------------------------------------------------------------------
  // Фаза: defender_choice (20 сек)
  // -------------------------------------------------------------------------

  private startDefenderChoice(): void {
    // Таймаут из конфига (секунды → миллисекунды)
    const timeoutMs = this.opts.config.responseTimeout * 1000
    this.activeTimer = this.clock.setTimeout(() => {
      // Таймаут — автоматическая защита
      this.handleAutoDefend('timeout')
    }, timeoutMs)
  }

  /** Обработка выбора защищающегося */
  private handleDefenderChoice(action: Action.Defend | Action.Attack): void {
    this.duelState.defenderAction = action
    this.clearActiveTimer()

    // Уведомляем нападающего о выборе защищающегося
    const chosenMsg: DuelMsg_DefenderChosen = { action }
    this.broadcast(DUEL_MSG.DEFENDER_CHOSEN, chosenMsg)

    this.setPhase(DuelPhase.Resolving)
  }

  /** Авто-defend по таймауту или оффлайну */
  private handleAutoDefend(reason: 'timeout' | 'offline'): void {
    this.duelState.defenderAction = Action.Defend
    this.clearActiveTimer()

    this.broadcastAutoAction('defender', Action.Defend, reason)
    this.setPhase(DuelPhase.Resolving)
  }

  // -------------------------------------------------------------------------
  // Фаза: resolving — расчёт исхода
  // -------------------------------------------------------------------------

  private async doResolve(): Promise<void> {
    console.log(`[DuelRoom] doResolve: attacker=${this.duelState.attackerAction}, defender=${this.duelState.defenderAction}`)
    const input: DuelInput = {
      attackerId: this.opts.attackerId,
      defenderId: this.opts.defenderId,
      attackerWeight: this.opts.attackerWeight,
      defenderWeight: this.opts.defenderWeight,
      attackerAction: this.duelState.attackerAction!,
      defenderAction: this.duelState.defenderAction!,
      attackerLeague: this.opts.attackerLeague,
      defenderLeague: this.opts.defenderLeague,
      isBotDefender: this.opts.isBotDefender,
      mode: this.opts.mode,
      // Comeback-баффы будут заполняться из профилей при интеграции
      attackerComebackActive: false,
      attackerComebackMultiplier: 1,
      defenderComebackActive: false,
      defenderComebackMultiplier: 1,
    }

    const outcome: DuelOutcome = resolveOutcome(input, this.opts.config)

    // Применяем результат боя в БД (атомарная транзакция)
    try {
      const { duelSettlementService } = await import('../meta/services/DuelSettlementService')
      await duelSettlementService.settle({
        duelId: this.opts.duelId,
        input,
        outcome,
        config: {
          minWeight: runtimeConfig.leagues.minWeight,
          surpriseEnterThreshold: runtimeConfig.leagues.surpriseEnterThreshold,
          surpriseExitThreshold: runtimeConfig.leagues.surpriseExitThreshold,
          comebackFights: runtimeConfig.comeback.comebackFights,
          comebackTimeoutMinutes: runtimeConfig.comeback.comebackTimeout,
          comebackGainBonus: runtimeConfig.comeback.comebackGainBonus,
          newLeaderShieldMinutes: runtimeConfig.shelter.newLeaderShieldHours * 60,
          battleLogMaxEntries: runtimeConfig.leaderboard.battleLogMaxEntries,
        },
      })

      // Освобождаем блокировку activeDuel для нападающего
      try {
        const { DuelCoordinator } = await import('../meta/services/DuelCoordinator')
        DuelCoordinator.clearActiveDuel(this.opts.attackerId)
      } catch {
        // Не критично — TTL 120s сработает как fallback
      }

      // Формируем снимок результата для клиентов
      const result = {
        duelId: this.opts.duelId,
        mode: this.opts.mode,
        outcomeType: outcome.outcomeType,
        attacker: {
          id: this.opts.attackerId,
          displayName: this.opts.attackerId,
          weight: this.opts.attackerWeight,
          weightDelta: outcome.attackerWeightDelta,
          action: this.duelState.attackerAction!,
        },
        defender: {
          id: this.opts.defenderId ?? 'bot',
          displayName: this.opts.isBotDefender ? 'Бот' : (this.opts.defenderId ?? 'Защитник'),
          weight: this.opts.defenderWeight,
          weightDelta: outcome.defenderWeightDelta,
          action: this.duelState.defenderAction!,
        },
        isBreak: outcome.isBreak,
        figurine: null, // Определяется CollectionService при интеграции
        createdAt: new Date().toISOString(),
      }

      this.broadcast(DUEL_MSG.RESULT, result)
      this.setPhase(DuelPhase.Resolved)
    } catch (err) {
      console.error('[DuelRoom] Ошибка settlement:', err)

      // Освобождаем блокировку и при ошибке — иначе игрок заблокирован до TTL
      try {
        const { DuelCoordinator } = await import('../meta/services/DuelCoordinator')
        DuelCoordinator.clearActiveDuel(this.opts.attackerId)
      } catch { /* TTL 120s как fallback */ }

      // Settlement не прошёл — не отправляем RESULT, уведомляем об ошибке
      const errorMsg: DuelMsg_Error = {
        code: 'SETTLEMENT_FAILED',
        message: 'Ошибка применения результата боя',
      }
      this.broadcast(DUEL_MSG.ERROR, errorMsg)
      this.disconnect()
    }
  }

  // -------------------------------------------------------------------------
  // Фаза: resolved — ожидание перед закрытием
  // -------------------------------------------------------------------------

  private startClosingCountdown(): void {
    this.activeTimer = this.clock.setTimeout(() => {
      this.setPhase(DuelPhase.Closing)
    }, CLOSE_DELAY_MS)
  }

  // -------------------------------------------------------------------------
  // Утилиты
  // -------------------------------------------------------------------------

  /** Очистить активный таймер */
  private clearActiveTimer(): void {
    if (this.activeTimer) {
      this.activeTimer.clear()
      this.activeTimer = null
    }
  }

  /** Отправить уведомление об автоматическом действии */
  private broadcastAutoAction(
    side: 'attacker' | 'defender',
    action: Action,
    reason: 'timeout' | 'offline',
  ): void {
    const msg: DuelMsg_AutoAction = { side, action, reason }
    this.broadcast(DUEL_MSG.AUTO_ACTION, msg)
  }

  /** Отправить ошибку конкретному клиенту */
  private sendError(client: Client, code: string, message: string): void {
    const msg: DuelMsg_Error = { code, message }
    this.send(client, DUEL_MSG.ERROR, msg)
  }
}
