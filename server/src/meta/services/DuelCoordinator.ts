// ============================================================================
// DuelCoordinator — оркестратор создания боёв (Архитектура 6.1)
// Проверяет ограничения, фиксирует снимки масс, создаёт DuelRoom.
// ============================================================================

import { v4 as uuid } from 'uuid'
import { DuelMode, League } from '@surprise-arena/shared'
import { cache } from '../../db/cache'
import { ticketWalletService } from './TicketWalletService'
import { huntMatchmaker } from './HuntMatchmaker'
import type { DuelConfig } from './DuelResolver'

// ---------------------------------------------------------------------------
// Типы
// ---------------------------------------------------------------------------

/** Профиль участника боя (минимальный набор данных для создания комнаты) */
export interface DuelParticipant {
  id: string
  displayName: string
  weight: number
  league: League
  /** Участник — бот (только для защищающегося) */
  isBot?: boolean
  /** Активен ли comeback-бафф (x2 после разбивания) */
  comebackActive?: boolean
  /** Множитель comeback (обычно 2.0) */
  comebackMultiplier?: number
  /** Активен ли Premium статус */
  premiumActive?: boolean
  /** Активен ли VIP статус */
  vipActive?: boolean
}

/** Результат создания комнаты — данные для подключения нападающего */
export interface DuelCreationResult {
  duelId: string
  roomId: string
  sessionId: string
  processId: string
  /** Токен подключения нападающего (FR-ebc) */
  attackerJoinToken: string
  roomOptions?: Record<string, unknown>
}

// ---------------------------------------------------------------------------
// Ключ блокировки активного боя
// ---------------------------------------------------------------------------

/** TTL блокировки одновременного боя (мс) — 60 секунд (макс. бой ~47с + запас) */
const ACTIVE_DUEL_TTL_MS = 60_000

/** Задержка safety-таймера (мс) — если комната не создана за 20с, снимаем lock.
 *  20с даёт запас для event loop lag (onCreate приоритетнее setTimeout в Node.js,
 *  но при перегрузке timer может сработать с задержкой — 20с гарантирует
 *  что onCreate успеет отработать даже при 5с лага). */
const SAFETY_TIMER_MS = 20_000

/** Формирует ключ кэша для блокировки активного боя */
function activeDuelKey(profileId: string): string {
  return `activeDuel:${profileId}`
}

// ---------------------------------------------------------------------------
// DuelCoordinator
// ---------------------------------------------------------------------------

export class DuelCoordinator {
  /**
   * Запуск охоты — случайный подбор цели (DuelMode.Hunt).
   *
   * @param attacker    — профиль нападающего
   * @param defender    — профиль защищающегося (может быть ботом)
   * @param config      — конфигурация баланса боя
   * @returns данные для подключения к комнате
   * @throws если нападающий уже в активном бою
   */
  async startHunt(
    attacker: DuelParticipant,
    defender: DuelParticipant,
    config: DuelConfig,
    ticketCost?: number,
    defenderFromOnlinePool?: boolean,
  ): Promise<DuelCreationResult> {
    return this.createDuel(attacker, defender, DuelMode.Hunt, config, ticketCost, defenderFromOnlinePool)
  }

  /**
   * Запуск рейда — целевая атака из рейтинга (DuelMode.Raid).
   *
   * @param attacker    — профиль нападающего
   * @param defender    — профиль защищающегося
   * @param config      — конфигурация баланса боя
   * @returns данные для подключения к комнате
   * @throws если нападающий уже в активном бою
   */
  async startRaid(
    attacker: DuelParticipant,
    defender: DuelParticipant,
    config: DuelConfig,
    ticketCost?: number,
  ): Promise<DuelCreationResult> {
    return this.createDuel(attacker, defender, DuelMode.Raid, config, ticketCost)
  }

  /**
   * Запуск ответного рейда из журнала (DuelMode.Revenge).
   *
   * @param attacker    — профиль нападающего
   * @param defender    — профиль защищающегося
   * @param config      — конфигурация баланса боя
   * @returns данные для подключения к комнате
   * @throws если нападающий уже в активном бою
   */
  async startRevenge(
    attacker: DuelParticipant,
    defender: DuelParticipant,
    config: DuelConfig,
    ticketCost?: number,
  ): Promise<DuelCreationResult> {
    return this.createDuel(attacker, defender, DuelMode.Revenge, config, ticketCost)
  }

  // -------------------------------------------------------------------------
  // Внутренняя логика создания боя
  // -------------------------------------------------------------------------

  /**
   * Общая логика создания DuelRoom.
   * Проверяет блокировку одновременного боя, фиксирует снимки масс,
   * создаёт комнату через Colyseus matchMaker.
   */
  private async createDuel(
    attacker: DuelParticipant,
    defender: DuelParticipant,
    mode: DuelMode,
    config: DuelConfig,
    ticketCost?: number,
    defenderFromOnlinePool?: boolean,
  ): Promise<DuelCreationResult> {
    // Проверка: один бой одновременно для нападающего
    if (cache.has(activeDuelKey(attacker.id))) {
      throw new Error('ALREADY_IN_DUEL')
    }

    const duelId = uuid()
    // Отдельные токены для каждого участника — нападающий не может занять роль защитника (FR-ebc)
    const attackerJoinToken = uuid()
    const defenderJoinToken = uuid()

    // Фиксация снимков масс на момент создания комнаты
    const roomOptions = {
      duelId,
      attackerId: attacker.id,
      attackerDisplayName: attacker.displayName,
      defenderId: defender.isBot ? null : defender.id,
      defenderDisplayName: defender.displayName,
      attackerWeight: attacker.weight,
      defenderWeight: defender.weight,
      attackerLeague: attacker.league,
      defenderLeague: defender.league,
      isBotDefender: defender.isBot ?? false,
      mode,
      config,
      // Comeback-баффы участников
      attackerComebackActive: attacker.comebackActive ?? false,
      attackerComebackMultiplier: attacker.comebackMultiplier ?? 1,
      defenderComebackActive: defender.comebackActive ?? false,
      defenderComebackMultiplier: defender.comebackMultiplier ?? 1,
      // Premium/VIP статус
      attackerPremiumActive: attacker.premiumActive ?? false,
      attackerVipActive: attacker.vipActive ?? false,
      defenderPremiumActive: defender.premiumActive ?? false,
      defenderVipActive: defender.vipActive ?? false,
      premiumGainBonus: config.premiumGainBonus ?? 0,
      vipGainBonus: config.vipGainBonus ?? 0,
      ticketCost: ticketCost ?? 0,
      attackerJoinToken,
      defenderJoinToken,
    }

    // Проверка: один бой одновременно для non-bot защитника (FR-yh0)
    if (!defender.isBot && cache.has(activeDuelKey(defender.id))) {
      throw new Error('DEFENDER_IN_DUEL')
    }

    // Устанавливаем блокировку активного боя для обоих участников
    cache.set(activeDuelKey(attacker.id), duelId, ACTIVE_DUEL_TTL_MS)
    if (!defender.isBot) {
      cache.set(activeDuelKey(defender.id), duelId, ACTIVE_DUEL_TTL_MS)
    }

    // Сохраняем roomOptions в кэш — DuelRoom прочитает по duelId
    cache.set(`duelOptions:${duelId}`, roomOptions, 60_000)

    // Safety-таймер: если DuelRoom не создалась за 20с (duelOptions ещё в кэше),
    // полная компенсация: lock + билеты + matchmaker pool (BUG-1 + BUG-2)
    setTimeout(() => {
      if (cache.has(`duelOptions:${duelId}`)) {
        console.warn(`[DuelCoordinator] Safety-таймер: комната duelId=${duelId} не создана за ${SAFETY_TIMER_MS}мс — полная компенсация`)
        cache.delete(`duelOptions:${duelId}`)
        DuelCoordinator.clearActiveDuel(attacker.id, defender.isBot ? null : defender.id, duelId)
        // Возвращаем билеты — бой не состоялся (reserve/refund паттерн)
        if (ticketCost && ticketCost > 0) {
          ticketWalletService.refund(attacker.id, ticketCost).catch((err) => {
            console.error(`[DuelCoordinator] Ошибка refund при safety-таймере duelId=${duelId}:`, err)
          })
        }
        // Восстанавливаем участников в matchmaker pool (только реально удалённых из online pool)
        if (mode === DuelMode.Hunt) {
          huntMatchmaker.registerOnline({ id: attacker.id, weight: attacker.weight, league: attacker.league })
          if (defenderFromOnlinePool && !defender.isBot) {
            huntMatchmaker.registerOnline({ id: defender.id, weight: defender.weight, league: defender.league })
          }
        }
      }
    }, SAFETY_TIMER_MS)

    return {
      duelId,
      roomId: '',
      sessionId: duelId,
      processId: '',
      attackerJoinToken,
    }
  }

  // -------------------------------------------------------------------------
  // Утилиты
  // -------------------------------------------------------------------------

  /**
   * Снять блокировку активного боя (вызывается при завершении боя).
   * Используется DuelRoom или DuelSettlementService после применения результата.
   */
  static clearActiveDuel(profileId: string, defenderId?: string | null, duelId?: string): void {
    // Проверяем duelId чтобы не снять lock нового боя при onDispose старой комнаты
    if (duelId) {
      if (cache.get(activeDuelKey(profileId)) === duelId) {
        cache.delete(activeDuelKey(profileId))
      }
      if (defenderId && cache.get(activeDuelKey(defenderId)) === duelId) {
        cache.delete(activeDuelKey(defenderId))
      }
    } else {
      cache.delete(activeDuelKey(profileId))
      if (defenderId) {
        cache.delete(activeDuelKey(defenderId))
      }
    }
  }

  /**
   * Проверить, находится ли игрок в активном бою.
   */
  static isInDuel(profileId: string): boolean {
    return cache.has(activeDuelKey(profileId))
  }
}

export const duelCoordinator = new DuelCoordinator()
