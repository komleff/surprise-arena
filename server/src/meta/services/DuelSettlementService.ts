// ============================================================================
// DuelSettlementService — атомарное применение результата боя к БД
// Архитектура 3.4, GDD 7.5–7.6, 9.4
// Координирует обновление масс, лиг, журнала, коллекции, comeback, щита лидера
// в рамках одной PostgreSQL-транзакции.
// ============================================================================

import { Pool, PoolClient } from 'pg'
import { getPostgresPool } from '../../db/pool'
import { League, BattleOutcome, JournalEntryType, Rarity } from '@surprise-arena/shared'
import type { DuelInput, DuelOutcome } from './DuelResolver'

// ---------------------------------------------------------------------------
// Входные типы
// ---------------------------------------------------------------------------

/** Конфигурация для применения исхода боя */
export interface SettlementConfig {
  minWeight: number
  surpriseEnterThreshold: number
  surpriseExitThreshold: number
  comebackFights: number
  comebackTimeoutMinutes: number
  comebackGainBonus: number
  newLeaderShieldMinutes: number
  battleLogMaxEntries: number
}

/** Полный набор данных для применения исхода */
export interface SettlementInput {
  duelId: string
  input: DuelInput
  outcome: DuelOutcome
  config: SettlementConfig
}

// ---------------------------------------------------------------------------
// Сервис
// ---------------------------------------------------------------------------

export class DuelSettlementService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  // -------------------------------------------------------------------------
  // Публичный метод
  // -------------------------------------------------------------------------

  /**
   * Применить результат боя к БД в одной транзакции.
   * Идемпотентность: повторный вызов с тем же duelId пропускается (settled=true).
   */
  async settle(settlement: SettlementInput): Promise<void> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      // Шаг 0: идемпотентность — проверяем, не был ли бой уже обработан
      const alreadySettled = await this.checkAlreadySettled(client, settlement.duelId)
      if (alreadySettled) {
        await client.query('ROLLBACK')
        return
      }

      const { input, outcome, config } = settlement

      // Шаг 1: записать сессию боя
      await this.writeDuelSession(client, settlement)

      // Шаг 2: обновить массу нападающего
      const attackerNewWeight = input.attackerWeight + outcome.attackerWeightDelta
      const clampedAttackerWeight = Math.max(attackerNewWeight, config.minWeight)
      const attackerNewLeague = this.calcLeague(
        clampedAttackerWeight,
        input.attackerLeague,
        config,
      )
      await this.updateWeight(client, input.attackerId, clampedAttackerWeight, attackerNewLeague)

      // Шаг 3: обновить массу защитника (пропускаем для ботов)
      let defenderNewLeague = input.defenderLeague
      if (!input.isBotDefender && input.defenderId) {
        const defenderNewWeight = input.defenderWeight + outcome.defenderWeightDelta
        const clampedDefenderWeight = Math.max(defenderNewWeight, config.minWeight)
        defenderNewLeague = this.calcLeague(
          clampedDefenderWeight,
          input.defenderLeague,
          config,
        )
        await this.updateWeight(client, input.defenderId, clampedDefenderWeight, defenderNewLeague)
      }

      // Шаг 4: лиговые переходы уже рассчитаны при updateWeight (шаги 2–3)

      // Шаг 5: записать журнал для обеих сторон
      await this.writeBattleLog(
        client,
        input.attackerId,
        settlement.duelId,
        input.defenderId,
        outcome.attackerWeightDelta,
        outcome,
        config.battleLogMaxEntries,
      )

      if (!input.isBotDefender && input.defenderId) {
        await this.writeBattleLog(
          client,
          input.defenderId,
          settlement.duelId,
          input.attackerId,
          outcome.defenderWeightDelta,
          outcome,
          config.battleLogMaxEntries,
        )
      }

      // Шаг 6: разбивание — сброс массы, добавление фигурки в коллекцию
      if (outcome.isBreak && outcome.breakSide) {
        const brokenPlayerId = outcome.breakSide === 'attacker'
          ? input.attackerId
          : input.defenderId

        // Для ботов-защитников пропускаем
        if (brokenPlayerId && !(outcome.breakSide === 'defender' && input.isBotDefender)) {
          // Масса уже сброшена при updateWeight (дельта учитывает сброс до minWeight)
          // Добавляем фигурку в коллекцию
          if (outcome.figurineRarity) {
            await this.addFigurineToCollection(
              client,
              brokenPlayerId,
              settlement.duelId,
              outcome.figurineRarity as Rarity,
            )
          }

          // Шаг 7: активировать comeback для разбитого игрока
          await this.activateComeback(
            client,
            brokenPlayerId,
            config.comebackGainBonus,
            config.comebackFights,
            config.comebackTimeoutMinutes,
          )
        }
      }

      // Шаг 8: щит лидера — если нападающий победил, проверяем #1 в Лиге сюрпризов (FR-12)
      if (
        outcome.winnerSide === 'attacker' &&
        attackerNewLeague === League.Surprise
      ) {
        const isTopOne = await this.checkIsTopOne(client, input.attackerId)
        if (isTopOne) {
          await this.setShield(client, input.attackerId, config.newLeaderShieldMinutes)
        }
      }

      // Шаг 9: обновить last_active_at
      await this.touchActivity(client, input.attackerId)
      if (!input.isBotDefender && input.defenderId) {
        await this.touchActivity(client, input.defenderId)
      }

      // Шаг 10: пометить сессию боя как обработанную
      await this.markSettled(client, settlement.duelId)

      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  // -------------------------------------------------------------------------
  // Приватные методы — работа с транзакционным клиентом
  // -------------------------------------------------------------------------

  /** Проверить, был ли бой уже обработан (идемпотентность) */
  private async checkAlreadySettled(client: PoolClient, duelId: string): Promise<boolean> {
    const { rows } = await client.query(
      'SELECT settled FROM surprise_duel_sessions WHERE id = $1',
      [duelId],
    )
    if (rows.length === 0) return false
    return rows[0].settled === true
  }

  /** Записать сессию боя в БД */
  private async writeDuelSession(client: PoolClient, settlement: SettlementInput): Promise<void> {
    const { duelId, input, outcome } = settlement
    await client.query(
      `INSERT INTO surprise_duel_sessions
         (id, attacker_id, defender_id, mode,
          attacker_weight_snap, defender_weight_snap,
          attacker_action, defender_action,
          outcome_type, attacker_weight_delta, defender_weight_delta,
          is_break, break_side, figurine_rarity, settled)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, FALSE)
       ON CONFLICT (id) DO NOTHING`,
      [
        duelId,
        input.attackerId,
        input.defenderId,
        input.mode,
        input.attackerWeight,
        input.defenderWeight,
        input.attackerAction,
        input.defenderAction,
        outcome.outcomeType,
        outcome.attackerWeightDelta,
        outcome.defenderWeightDelta,
        outcome.isBreak,
        outcome.breakSide,
        outcome.figurineRarity,
      ],
    )
  }

  /** Обновить массу и лигу игрока */
  private async updateWeight(
    client: PoolClient,
    profileId: string,
    newWeight: number,
    newLeague: League,
  ): Promise<void> {
    await client.query(
      `UPDATE surprise_egg_profiles
       SET weight = $2, league = $3, updated_at = NOW()
       WHERE id = $1`,
      [profileId, newWeight, newLeague],
    )
  }

  /**
   * Рассчитать лигу по двухпороговой модели (Architecture, FR-01).
   * Вход в Лигу сюрпризов: >= surpriseEnterThreshold.
   * Выход: < surpriseExitThreshold.
   * Буферная зона — сохраняем текущую лигу (гистерезис).
   */
  private calcLeague(
    weight: number,
    currentLeague: League,
    config: SettlementConfig,
  ): League {
    if (weight >= config.surpriseEnterThreshold) {
      return League.Surprise
    }
    if (weight < config.surpriseExitThreshold) {
      return League.Growth
    }
    // Буферная зона — сохраняем текущую лигу
    return currentLeague
  }

  /** Записать запись в журнал боёв и применить лимит записей */
  private async writeBattleLog(
    client: PoolClient,
    profileId: string,
    duelId: string,
    opponentId: string | null,
    weightDelta: number,
    outcome: DuelOutcome,
    maxEntries: number,
  ): Promise<void> {
    // Вставляем запись в журнал
    await client.query(
      `INSERT INTO surprise_journal
         (profile_id, entry_type, duel_id, opponent_id, weight_delta, meta)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        profileId,
        JournalEntryType.BattleResult,
        duelId,
        opponentId,
        weightDelta,
        JSON.stringify({
          outcomeType: outcome.outcomeType,
          isBreak: outcome.isBreak,
          breakSide: outcome.breakSide,
          figurineRarity: outcome.figurineRarity,
          fleeSucceeded: outcome.fleeSucceeded,
        }),
      ],
    )

    // Удаляем старые записи если превышен лимит
    await client.query(
      `DELETE FROM surprise_journal
       WHERE id IN (
         SELECT id FROM surprise_journal
         WHERE profile_id = $1
         ORDER BY created_at DESC
         OFFSET $2
       )`,
      [profileId, maxEntries],
    )
  }

  /** Добавить фигурку в коллекцию после разбивания */
  private async addFigurineToCollection(
    client: PoolClient,
    profileId: string,
    duelId: string,
    rarity: Rarity,
  ): Promise<void> {
    await client.query(
      `INSERT INTO surprise_collection
         (profile_id, duel_id, rarity)
       VALUES ($1, $2, $3)`,
      [profileId, duelId, rarity],
    )
  }

  /** Активировать усиление после разбивания (FR-13) */
  private async activateComeback(
    client: PoolClient,
    profileId: string,
    multiplier: number,
    fights: number,
    timeoutMinutes: number,
  ): Promise<void> {
    await client.query(
      `UPDATE surprise_egg_profiles
       SET comeback_multiplier = $2,
           comeback_wins_left = $3,
           comeback_until = NOW() + INTERVAL '1 minute' * $4,
           updated_at = NOW()
       WHERE id = $1`,
      [profileId, multiplier, fights, timeoutMinutes],
    )
  }

  /** Проверить, является ли игрок #1 по массе в Лиге сюрпризов */
  private async checkIsTopOne(client: PoolClient, profileId: string): Promise<boolean> {
    const { rows } = await client.query(
      `SELECT id FROM surprise_egg_profiles
       WHERE league = 'surprise'
       ORDER BY weight DESC
       LIMIT 1`,
    )
    if (rows.length === 0) return false
    return rows[0].id === profileId
  }

  /** Установить щит лидера (FR-12) */
  private async setShield(
    client: PoolClient,
    profileId: string,
    durationMinutes: number,
  ): Promise<void> {
    await client.query(
      `UPDATE surprise_egg_profiles
       SET shield_until = NOW() + INTERVAL '1 minute' * $2, updated_at = NOW()
       WHERE id = $1`,
      [profileId, durationMinutes],
    )
  }

  /** Обновить время последней активности */
  private async touchActivity(client: PoolClient, profileId: string): Promise<void> {
    await client.query(
      `UPDATE surprise_egg_profiles
       SET last_active_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [profileId],
    )
  }

  /** Пометить сессию боя как обработанную */
  private async markSettled(client: PoolClient, duelId: string): Promise<void> {
    await client.query(
      `UPDATE surprise_duel_sessions
       SET settled = TRUE
       WHERE id = $1`,
      [duelId],
    )
  }
}

export const duelSettlementService = new DuelSettlementService()
