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
import { comebackBuffService } from './ComebackBuffService'
import { runtimeConfig } from '../../config/ConfigLoader'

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
  async settle(settlement: SettlementInput): Promise<{ figurineRarity: string | null }> {
    let figurineRarity: string | null = null
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      const { input, outcome, config } = settlement

      // Шаг 0+1: атомарный INSERT сессии с захватом (settled=FALSE).
      // ON CONFLICT → проверяем settled. Если TRUE — дубликат, пропускаем.
      // Это решает race condition: только один из конкурентных вызовов успешно вставит строку.
      console.log('[Settlement] Шаг 0: claim session...')
      const claimed = await this.claimDuelSession(client, settlement)
      if (!claimed) {
        await client.query('ROLLBACK')
        return { figurineRarity: null }
      }

      // Шаг 1.5: запоминаем текущего лидера ДО изменения масс (для щита лидера, FR-12)
      console.log('[Settlement] Шаг 1.5: getTopPlayer...')
      const oldLeader = await this.getTopPlayer(client)

      // Шаг 1.6: определяем редкость фигурки ДО обновления массы (пока игрок ещё в Surprise)
      console.log('[Settlement] Шаг 1.6: figurine rarity... isBreak=', outcome.isBreak)
      if (outcome.isBreak && outcome.breakSide) {
        const brokenId = outcome.breakSide === 'attacker' ? input.attackerId : input.defenderId
        if (brokenId && !(outcome.breakSide === 'defender' && input.isBotDefender)) {
          const position = await this.getPlayerPosition(client, brokenId)
          figurineRarity = this.getRarityByPosition(position)
        }
      }

      console.log('[Settlement] Шаг 2: updateWeight attacker...')
      const attackerNewWeight = Math.round(input.attackerWeight + outcome.attackerWeightDelta)
      const clampedAttackerWeight = Math.max(attackerNewWeight, config.minWeight)
      const attackerNewLeague = this.calcLeague(
        clampedAttackerWeight,
        input.attackerLeague,
        config,
      )
      await this.updateWeight(client, input.attackerId, clampedAttackerWeight, attackerNewLeague)

      console.log('[Settlement] Шаг 3: updateWeight defender...')
      let defenderNewLeague = input.defenderLeague
      if (!input.isBotDefender && input.defenderId && !outcome.isRigged) {
        const defenderNewWeight = Math.round(input.defenderWeight + outcome.defenderWeightDelta)
        const clampedDefenderWeight = Math.max(defenderNewWeight, config.minWeight)
        defenderNewLeague = this.calcLeague(
          clampedDefenderWeight,
          input.defenderLeague,
          config,
        )
        await this.updateWeight(client, input.defenderId, clampedDefenderWeight, defenderNewLeague)
      }

      // Шаг 4: лиговые переходы уже рассчитаны при updateWeight (шаги 2–3)

      console.log('[Settlement] Шаг 5: writeBattleLog...')
      await this.writeBattleLog(
        client,
        input.attackerId,
        settlement.duelId,
        input.defenderId,
        outcome.attackerWeightDelta,
        outcome,
        config.battleLogMaxEntries,
      )

      if (!input.isBotDefender && input.defenderId && !outcome.isRigged) {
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

      console.log('[Settlement] Шаг 6: break handling...')
      if (outcome.isBreak && outcome.breakSide) {
        const brokenPlayerId = outcome.breakSide === 'attacker'
          ? input.attackerId
          : input.defenderId

        // Для ботов-защитников пропускаем
        if (brokenPlayerId && !(outcome.breakSide === 'defender' && input.isBotDefender)) {
          // Редкость уже определена в шаге 1.6 (до updateWeight)
          const rarity = figurineRarity ?? 'common'
          const designNum = Math.floor(Math.random() * 4) + 1
          const figurineId = `${rarity}_${designNum}`
          await this.addFigurineToCollection(
            client,
            brokenPlayerId,
            figurineId,
            rarity as Rarity,
          )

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

      console.log('[Settlement] Шаг 8: shield leader...')
      // Щит лидера (FR-12) — выдаётся НОВОМУ лидеру после смены #1
      {
        const newLeader = await this.getTopPlayer(client)
        // Щит только если лидер сменился (новый #1 != старый #1)
        if (
          newLeader &&
          (!oldLeader || newLeader.id !== oldLeader.id)
        ) {
          await this.setShield(client, newLeader.id, config.newLeaderShieldMinutes)
        }
      }

      // Шаг 9: обновить last_active_at
      await this.touchActivity(client, input.attackerId)
      if (!input.isBotDefender && input.defenderId) {
        await this.touchActivity(client, input.defenderId)
      }

      // Шаг 10: COMMIT транзакции
      console.log('[Settlement] Шаг 10: COMMIT...')
      await client.query('COMMIT')
      console.log('[Settlement] COMMIT done')

      // Шаг 11: декремент comeback-счётчика ПОСЛЕ коммита (отдельный connection)
      // Не в транзакции — избегаем deadlock (applyWin использует pool.query)
      if (outcome.winnerSide !== 'none') {
        const winnerId = outcome.winnerSide === 'attacker'
          ? input.attackerId
          : input.defenderId
        if (winnerId) {
          try {
            await comebackBuffService.applyWin(winnerId)
          } catch {
            // Не критично — бафф истечёт по таймауту 30мин
          }
        }
      }

      return { figurineRarity }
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

  /**
   * Атомарный INSERT + захват сессии боя.
   * INSERT ... ON CONFLICT DO NOTHING: если строка уже есть — конкурент опередил.
   * Возвращает true если вставка прошла (мы первые), false если дубликат.
   */
  private async claimDuelSession(client: PoolClient, settlement: SettlementInput): Promise<boolean> {
    const { duelId, input, outcome } = settlement
    const { rows } = await client.query(
      `INSERT INTO surprise_duel_sessions
         (id, attacker_id, defender_id, mode,
          attacker_snapshot_weight, defender_snapshot_weight,
          attacker_action, defender_action,
          outcome_type, weight_delta_attacker, weight_delta_defender,
          is_break, is_bot_defender, settled)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, TRUE)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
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
        Math.round(outcome.attackerWeightDelta),
        Math.round(outcome.defenderWeightDelta),
        outcome.isBreak,
        input.isBotDefender,
      ],
    )
    // INSERT RETURNING вернёт строку только если вставка прошла (мы первые)
    // ON CONFLICT DO NOTHING → RETURNING пуст если строка уже существовала
    return rows.length > 0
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
      `INSERT INTO surprise_battle_log
         (profile_id, entry_type, duel_id, opponent_id, weight_delta, meta)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        profileId,
        JournalEntryType.BattleResult,
        duelId,
        opponentId,
        Math.round(weightDelta),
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
      `DELETE FROM surprise_battle_log
       WHERE id IN (
         SELECT id FROM surprise_battle_log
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
    figurineId: string,
    rarity: Rarity,
  ): Promise<void> {
    // Проверяем, есть ли уже такая фигурка (дубликат)
    const { rows: existing } = await client.query(
      `SELECT id FROM surprise_collection
       WHERE profile_id = $1 AND figurine_id = $2
       LIMIT 1`,
      [profileId, figurineId],
    )
    const isDuplicate = existing.length > 0

    await client.query(
      `INSERT INTO surprise_collection
         (profile_id, figurine_id, rarity, is_duplicate)
       VALUES ($1, $2, $3, $4)`,
      [profileId, figurineId, rarity, isDuplicate],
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

  /** Позиция игрока в рейтинге Лиги сюрпризов (для определения редкости фигурки) */
  private async getPlayerPosition(client: PoolClient, profileId: string): Promise<number> {
    const { rows } = await client.query(
      `SELECT position FROM (
         SELECT id, ROW_NUMBER() OVER (ORDER BY weight DESC) as position
         FROM surprise_egg_profiles
         WHERE league = 'surprise'
       ) ranked WHERE id = $1`,
      [profileId],
    )
    // Если игрок не в лиге сюрпризов (уже вылетел) — считаем последним
    return rows.length > 0 ? Number(rows[0].position) : 999
  }

  /** Редкость фигурки по позиции (balance.json breakRarity → collection.rarityTiers) */
  private getRarityByPosition(position: number): string {
    const tiers = runtimeConfig.collection?.rarityPositionTiers
    if (tiers) {
      for (const tier of tiers) {
        if (position <= tier.maxPosition) {
          return tier.rarity
        }
      }
    }
    return 'common'
  }

  /** Получить текущего лидера по массе в Лиге сюрпризов */
  private async getTopPlayer(client: PoolClient): Promise<{ id: string, weight: number } | null> {
    const { rows } = await client.query(
      `SELECT id, weight FROM surprise_egg_profiles
       WHERE league = 'surprise'
       ORDER BY weight DESC
       LIMIT 1`,
    )
    if (rows.length === 0) return null
    return { id: rows[0].id as string, weight: rows[0].weight as number }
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
}

export const duelSettlementService = new DuelSettlementService()
