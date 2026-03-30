// ============================================================================
// DuelRoom — Colyseus-комната боя (Архитектура 6.1–6.2)
// Транспорт сообщений с фазовой машиной, без тиковой симуляции.
// ============================================================================

import { Room, Client } from 'colyseus'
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
import { duelSettlementService } from '../meta/services/DuelSettlementService'
import { DuelCoordinator } from '../meta/services/DuelCoordinator'
import { runtimeConfig } from '../config/ConfigLoader'
import { cache } from '../db/cache'

// ---------------------------------------------------------------------------
// Параметры создания комнаты (передаются из DuelCoordinator)
// ---------------------------------------------------------------------------

/** Опции при создании DuelRoom */
export interface DuelRoomOptions {
  duelId: string
  attackerId: string
  defenderId: string | null
  attackerDisplayName: string
  defenderDisplayName: string
  attackerWeight: number
  defenderWeight: number
  attackerLeague: League
  defenderLeague: League
  isBotDefender: boolean
  mode: DuelMode
  config: DuelConfig
  /** Стоимость боя в билетах (списывается при settle) */
  ticketCost?: number
  /** Токены верификации подключения — по одному на участника (FR-ebc) */
  attackerJoinToken?: string
  defenderJoinToken?: string
  // Comeback-баффы участников
  attackerComebackActive?: boolean
  attackerComebackMultiplier?: number
  defenderComebackActive?: boolean
  defenderComebackMultiplier?: number
  // Premium/VIP статус
  attackerPremiumActive?: boolean
  attackerVipActive?: boolean
  defenderPremiumActive?: boolean
  defenderVipActive?: boolean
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
/** Время ожидания подключения защищающегося (мс) */
const DEFENDER_CONNECT_TIMEOUT_MS = 10_000
/** Страховочный таймаут фазы resolving — защита от зависания (мс) */
const RESOLVE_SAFETY_TIMEOUT_MS = 15_000

// ---------------------------------------------------------------------------
// DuelRoom
// ---------------------------------------------------------------------------

export class DuelRoom extends Room {
  /** Параметры боя, зафиксированные при создании */
  private opts!: DuelRoomOptions
  /** Внутреннее состояние фазовой машины */
  private duelState!: DuelRoomState
  /** Текущий активный таймер (для отмены при досрочном действии) */
  private activeTimer: ReturnType<typeof setTimeout> | null = null
  /** Идентификатор сессии нападающего */
  private attackerSessionId: string | null = null
  /** Идентификатор сессии защищающегося */
  private defenderSessionId: string | null = null

  // -------------------------------------------------------------------------
  // Жизненный цикл Colyseus
  // -------------------------------------------------------------------------

  onCreate(options: Record<string, any>): void {
    // Клиент передаёт только { duelId } — полные options в кэше
    const duelId = options.duelId as string
    const cachedOpts = cache.get(`duelOptions:${duelId}`) as DuelRoomOptions | undefined
    if (!cachedOpts) {
      throw new Error(`Не найдены options в кэше для duelId=${duelId}`)
    }
    cache.delete(`duelOptions:${duelId}`)
    console.log(`[DuelRoom] onCreate: duelId=${duelId}, bot=${cachedOpts.isBotDefender}`)
    this.opts = cachedOpts
    this.maxClients = 2

    this.duelState = {
      phase: DuelPhase.Created,
      attackerAction: null,
      defenderAction: null,
    }

    // Отключаем автоматическую синхронизацию состояния (не нужна)
    this.setPatchRate(null)

    this.registerMessageHandlers()

    // Запускаем внутренние часы комнаты: без этого this.clock.setTimeout
    // не гарантирует срабатывание фазовых таймеров (attacker/defender/closing).
    this.clock.start()

    // НЕ lock() и НЕ startAttackerChoice() здесь —
    // ждём подключения нападающего в onJoin()
  }

  onJoin(client: Client, options?: Record<string, unknown>): void {
    const joinToken = options?.joinToken as string | undefined
    console.log(`[DuelRoom] onJoin: sessionId=${client.sessionId}, hasToken=${!!joinToken}`)

    // Верификация и назначение роли по токену (FR-ebc)
    // Каждый участник получает свой уникальный токен — нельзя занять чужую роль
    const isAttacker = joinToken === this.opts.attackerJoinToken
    const isDefender = joinToken === this.opts.defenderJoinToken

    if (!joinToken || (!isAttacker && !isDefender)) {
      const err: DuelMsg_Error = { code: 'UNAUTHORIZED', message: 'Неверный токен подключения' }
      this.send(client, DUEL_MSG.ERROR, err)
      client.leave(4001)
      return
    }

    if (isAttacker && !this.attackerSessionId) {
      this.attackerSessionId = client.sessionId

      // Отправляем нападающему информацию о цели (защищающемся)
      const targetInfo: DuelMsg_TargetInfo = {
        id: this.opts.defenderId ?? undefined,
        displayName: this.opts.isBotDefender ? 'Бот' : (this.opts.defenderDisplayName ?? 'Защитник'),
        weight: this.opts.defenderWeight,
        league: this.opts.defenderLeague,
        isBot: this.opts.isBotDefender,
      }
      this.send(client, DUEL_MSG.TARGET_INFO, targetInfo)

      // Начинаем фазу выбора нападающего только после подключения
      this.setPhase(
        DuelPhase.AttackerChoice,
        runtimeConfig.battle.attackerChoiceTimeout * 1000,
      )
    } else if (isDefender && !this.defenderSessionId) {
      this.defenderSessionId = client.sessionId

      // Отправляем защищающемуся информацию о нападающем
      const targetInfo: DuelMsg_TargetInfo = {
        id: this.opts.attackerId,
        displayName: this.opts.attackerDisplayName ?? 'Нападающий',
        weight: this.opts.attackerWeight,
        league: this.opts.attackerLeague,
        isBot: false,
      }
      this.send(client, DUEL_MSG.TARGET_INFO, targetInfo)

      // Если ожидаем подключения защищающегося — сразу переходим к выбору
      if (this.duelState.phase === DuelPhase.DefenderWaitConnect) {
        this.setPhase(
          DuelPhase.DefenderChoice,
          runtimeConfig.battle.responseTimeout * 1000,
        )
      }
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
    this.clock.stop()
    // Гарантируем очистку блокировки при любом завершении комнаты
    try {
      DuelCoordinator.clearActiveDuel(this.opts.attackerId, this.opts.defenderId, this.opts.duelId)
    } catch { /* не критично */ }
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
        this.setPhase(
          DuelPhase.DefenderChoice,
          runtimeConfig.battle.responseTimeout * 1000,
        )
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
        this.doResolve().catch((err) => {
          console.error('[DuelRoom] Критическая ошибка doResolve:', err)
          this.handleResolveFatalError()
        })
        // Страховочный таймер — если resolving зависнет, принудительно закрываем
        this.activeTimer = setTimeout(() => {
          console.error('[DuelRoom] Resolving safety timeout — принудительное завершение')
          this.handleResolveFatalError()
        }, RESOLVE_SAFETY_TIMEOUT_MS)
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
    const timeoutMs = runtimeConfig.battle.attackerChoiceTimeout * 1000
    this.activeTimer = setTimeout(() => {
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
      // Побег: если бот — 67% defend / 33% attack (как при обычной атаке)
      if (this.opts.isBotDefender) {
        const botAction = Math.random() < 0.67 ? Action.Defend : Action.Attack
        this.duelState.defenderAction = botAction
        this.broadcastAutoAction('defender', botAction, 'offline')
        this.setPhase(DuelPhase.Resolving)
      } else {
        // Против реального игрока: дать защищающемуся шанс на перехват
        // Арх. 7.1: flee vs defend — побег успешен, flee vs attack — перехват
        this.setPhase(DuelPhase.DefenderWaitConnect, DEFENDER_CONNECT_TIMEOUT_MS)
      }
    } else {
      // Атака — переходим к подключению защищающегося
      this.setPhase(DuelPhase.DefenderWaitConnect, DEFENDER_CONNECT_TIMEOUT_MS)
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

    // При авто-flee бот решает сразу, реальный игрок получает шанс на перехват
    if (this.opts.isBotDefender) {
      const botAction = Math.random() < 0.67 ? Action.Defend : Action.Attack
      this.duelState.defenderAction = botAction
      this.broadcastAutoAction('defender', botAction, 'offline')
      this.setPhase(DuelPhase.Resolving)
    } else {
      this.setPhase(DuelPhase.DefenderWaitConnect, DEFENDER_CONNECT_TIMEOUT_MS)
    }
  }

  // -------------------------------------------------------------------------
  // Фаза: defender_wait_connect
  // -------------------------------------------------------------------------

  private startDefenderWaitConnect(): void {
    // Если бот — выбор действия 67% defend / 33% attack (GDD 12, решение оператора)
    if (this.opts.isBotDefender) {
      const botAction = Math.random() < 0.67 ? Action.Defend : Action.Attack
      this.duelState.defenderAction = botAction
      this.broadcastAutoAction('defender', botAction, 'offline')
      this.setPhase(DuelPhase.Resolving)
      return
    }

    // Если защищающийся уже подключён — сразу в фазу выбора
    if (this.defenderSessionId) {
      this.setPhase(
        DuelPhase.DefenderChoice,
        runtimeConfig.battle.responseTimeout * 1000,
      )
      return
    }

    // v1: только авто-защита — живой защитник не реализован (нет push-уведомлений).
    // Таймер стартует с 10с для клиента, но через 1-2с «противник отвечает досрочно» (BUG-5).
    // Рандомизация задержки 1000-2000мс для естественности.
    const fakeResponseDelay = 1000 + Math.floor(Math.random() * 1000)
    this.activeTimer = setTimeout(() => {
      this.handleAutoDefend('offline')
    }, fakeResponseDelay)
  }

  // -------------------------------------------------------------------------
  // Фаза: defender_choice (20 сек)
  // -------------------------------------------------------------------------

  private startDefenderChoice(): void {
    // Таймаут из конфига (секунды → миллисекунды)
    const timeoutMs = runtimeConfig.battle.responseTimeout * 1000
    this.activeTimer = setTimeout(() => {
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
    try {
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
        // Отображаемые имена участников (для журнала боёв)
        attackerDisplayName: this.opts.attackerDisplayName ?? 'Нападающий',
        defenderDisplayName: this.opts.isBotDefender ? 'Бот' : (this.opts.defenderDisplayName ?? 'Защитник'),
        // Comeback-баффы из профилей (переданы через DuelCoordinator)
        attackerComebackActive: this.opts.attackerComebackActive ?? false,
        attackerComebackMultiplier: this.opts.attackerComebackMultiplier ?? 1,
        defenderComebackActive: this.opts.defenderComebackActive ?? false,
        defenderComebackMultiplier: this.opts.defenderComebackMultiplier ?? 1,
        // Premium/VIP статус
        attackerPremiumActive: this.opts.attackerPremiumActive ?? false,
        attackerVipActive: this.opts.attackerVipActive ?? false,
        defenderPremiumActive: this.opts.defenderPremiumActive ?? false,
        defenderVipActive: this.opts.defenderVipActive ?? false,
        premiumGainBonus: runtimeConfig.premium.premiumGainBonus,
        vipGainBonus: runtimeConfig.premium.vipGainBonus,
      }

      // Строим DuelConfig из runtimeConfig (opts.config может не передаться через WS)
      const duelConfig: DuelConfig = {
        lossPct: runtimeConfig.battle.lossPct,
        gainRatio: runtimeConfig.battle.gainRatio,
        fleeTaxPct: runtimeConfig.battle.fleeTaxPct,
        minChance: runtimeConfig.battle.minChance,
        k: runtimeConfig.battle.k,
        actionShiftAA: runtimeConfig.battle.actionShiftAA,
        actionShiftAD: runtimeConfig.battle.actionShiftAD,
        baseFlee: runtimeConfig.battle.baseFlee,
        fleeWeightFactor: runtimeConfig.battle.fleeWeightFactor,
        minWeight: runtimeConfig.leagues.minWeight,
        surpriseExitThreshold: runtimeConfig.leagues.surpriseExitThreshold,
        attackerChoiceTimeout: runtimeConfig.battle.attackerChoiceTimeout,
        responseTimeout: runtimeConfig.battle.responseTimeout,
        premiumGainBonus: runtimeConfig.premium.premiumGainBonus,
        vipGainBonus: runtimeConfig.premium.vipGainBonus,
        comebackInSurpriseLeague: runtimeConfig.comeback.comebackInSurpriseLeague ?? true,
      }
      const outcome: DuelOutcome = resolveOutcome(input, duelConfig)

      // Применяем результат боя в БД (атомарная транзакция, включая списание билетов)
      const settlementResult = await duelSettlementService.settle({
        duelId: this.opts.duelId,
        input,
        outcome,
        ticketCost: this.opts.ticketCost,
        config: {
          minWeight: runtimeConfig.leagues.minWeight,
          surpriseEnterThreshold: runtimeConfig.leagues.surpriseEnterThreshold,
          surpriseExitThreshold: runtimeConfig.leagues.surpriseExitThreshold,
          comebackFights: runtimeConfig.comeback.comebackFights,
          comebackTimeoutMinutes: runtimeConfig.comeback.comebackTimeout,
          comebackGainBonus: runtimeConfig.comeback.comebackGainBonus,
          newLeaderShieldMinutes: runtimeConfig.shelter.newLeaderShieldHours * 60,
          battleLogMaxEntries: runtimeConfig.leaderboard.battleLogMaxEntries,
          rarityUpChanceBase: runtimeConfig.collection.rarityUpChanceBase,
          rarityUpChancePremium: runtimeConfig.collection.rarityUpChancePremium,
          rarityUpChanceVip: runtimeConfig.collection.rarityUpChanceVip,
        },
      })

      // Освобождаем блокировку activeDuel для обоих участников
      try {
        DuelCoordinator.clearActiveDuel(this.opts.attackerId, this.opts.defenderId, this.opts.duelId)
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
          displayName: this.opts.attackerDisplayName ?? 'Нападающий',
          weight: this.opts.attackerWeight,
          weightDelta: Math.round(outcome.attackerWeightDelta),
          action: this.duelState.attackerAction!,
        },
        defender: {
          id: this.opts.defenderId ?? 'bot',
          displayName: this.opts.isBotDefender ? 'Бот' : (this.opts.defenderDisplayName ?? 'Защитник'),
          weight: this.opts.defenderWeight,
          weightDelta: Math.round(outcome.defenderWeightDelta),
          action: this.duelState.defenderAction!,
        },
        isBreak: outcome.isBreak,
        figurine: settlementResult?.figurineRarity ? { rarity: settlementResult.figurineRarity, figurineId: settlementResult.figurineId } : null,
        createdAt: new Date().toISOString(),
      }

      console.log(`[DuelRoom] Broadcasting RESULT: ${outcome.outcomeType}, clients: ${this.clients.length}`)
      this.broadcast(DUEL_MSG.RESULT, result)
      this.setPhase(DuelPhase.Resolved)
    } catch (err: any) {
      // Нехватка билетов при settle — не фатальная ошибка, бой аннулируется (BUG-2)
      if (err?.message === 'INSUFFICIENT_TICKETS') {
        console.warn(`[DuelRoom] Недостаточно билетов при settle: duelId=${this.opts.duelId}`)
        DuelCoordinator.clearActiveDuel(this.opts.attackerId, this.opts.defenderId, this.opts.duelId)
        const errorMsg: DuelMsg_Error = {
          code: 'INSUFFICIENT_TICKETS',
          message: 'Недостаточно билетов — бой аннулирован',
        }
        this.broadcast(DUEL_MSG.ERROR, errorMsg)
        this.duelState.phase = DuelPhase.Closing
        this.clearActiveTimer()
        setTimeout(() => this.disconnect(), 500)
        return
      }
      console.error('[DuelRoom] Ошибка resolving/settlement:', err?.message, err?.code, err?.detail)
      console.error('[DuelRoom] Stack:', err?.stack?.split('\n').slice(0,5).join('\n'))
      this.handleResolveFatalError()
    }
  }

  /** Обработка фатальной ошибки при resolving — уведомить клиентов и закрыть комнату */
  private handleResolveFatalError(): void {
    // Защита от двойного вызова (catch + safety timeout)
    if (this.duelState.phase !== DuelPhase.Resolving) return

    // Освобождаем блокировку activeDuel для обоих участников
    DuelCoordinator.clearActiveDuel(this.opts.attackerId, this.opts.defenderId, this.opts.duelId)

    const errorMsg: DuelMsg_Error = {
      code: 'SETTLEMENT_FAILED',
      message: 'Ошибка применения результата боя',
    }
    this.broadcast(DUEL_MSG.ERROR, errorMsg)
    // Задержка перед disconnect — клиент должен получить ERROR до закрытия WS
    this.duelState.phase = DuelPhase.Closing
    this.clearActiveTimer()
    setTimeout(() => this.disconnect(), 500)
  }

  // -------------------------------------------------------------------------
  // Фаза: resolved — ожидание перед закрытием
  // -------------------------------------------------------------------------

  private startClosingCountdown(): void {
    this.activeTimer = setTimeout(() => {
      this.setPhase(DuelPhase.Closing)
    }, CLOSE_DELAY_MS)
  }

  // -------------------------------------------------------------------------
  // Утилиты
  // -------------------------------------------------------------------------

  /** Очистить активный таймер */
  private clearActiveTimer(): void {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer)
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
