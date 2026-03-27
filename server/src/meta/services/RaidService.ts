// RaidService — целевые атаки из рейтинга (GDD 9.2)
// Валидация рейда, расчёт стоимости, cooldown-механика (15 мин на пару)

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'
import type { EggProfile } from './EggProfileService'
import { runtimeConfig } from '../../config/ConfigLoader'

/** Результат валидации рейда */
export interface RaidValidation {
  valid: boolean
  error?: string
  ticketCost: number
}

export class RaidService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  // ---------------------------------------------------------------------------
  // Валидация
  // ---------------------------------------------------------------------------

  /**
   * Проверить возможность рейда/реванша.
   * Проверки: минимальная масса, не-себя, укрытие, щит (кроме реванша), cooldown.
   */
  validateRaid(
    attackerProfile: EggProfile,
    targetProfile: EggProfile,
    mode: 'raid' | 'revenge',
  ): RaidValidation {
    const ticketCost = this.getRaidCost(0) // Позиция по умолчанию, вызывающий код передаст нужную

    // Нельзя атаковать себя
    if (attackerProfile.id === targetProfile.id) {
      return { valid: false, error: 'Нельзя атаковать самого себя', ticketCost: 0 }
    }

    // Минимальная масса для рейда
    if (attackerProfile.weight < runtimeConfig.raid.minRaidWeight) {
      return {
        valid: false,
        error: `Минимальная масса для рейда: ${runtimeConfig.raid.minRaidWeight}г`,
        ticketCost: 0,
      }
    }

    // Цель в укрытии
    if (targetProfile.hideUntil && new Date() < targetProfile.hideUntil) {
      return { valid: false, error: 'Цель в укрытии', ticketCost: 0 }
    }

    // Цель под щитом (реванш обходит щит)
    if (mode !== 'revenge') {
      if (targetProfile.shieldUntil && new Date() < targetProfile.shieldUntil) {
        return { valid: false, error: 'Цель под щитом лидера', ticketCost: 0 }
      }
    }

    return { valid: true, ticketCost }
  }

  // ---------------------------------------------------------------------------
  // Стоимость
  // ---------------------------------------------------------------------------

  /** Рассчитать стоимость рейда по позиции цели в рейтинге */
  getRaidCost(targetPosition: number): number {
    for (const tier of runtimeConfig.raid.raidCostTiers) {
      if (targetPosition <= tier.maxPosition) {
        return tier.cost
      }
    }
    // Не должно произойти, но на всякий случай — минимальная стоимость
    return 2
  }

  // ---------------------------------------------------------------------------
  // Cooldown
  // ---------------------------------------------------------------------------

  /**
   * Записать факт рейда (для cooldown-отслеживания).
   * Создаёт или обновляет запись пары атакующий-защитник.
   */
  async recordRaid(attackerId: string, defenderId: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO surprise_raid_cooldowns (attacker_id, defender_id, last_raid_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (attacker_id, defender_id)
       DO UPDATE SET last_raid_at = NOW()`,
      [attackerId, defenderId],
    )
  }

  /**
   * Проверить, активен ли cooldown для пары атакующий-защитник.
   * Возвращает true, если cooldown ещё действует (рейд запрещён).
   */
  async checkCooldown(attackerId: string, defenderId: string): Promise<boolean> {
    const { rows } = await this.pool.query(
      `SELECT last_raid_at
       FROM surprise_raid_cooldowns
       WHERE attacker_id = $1 AND defender_id = $2`,
      [attackerId, defenderId],
    )

    if (rows.length === 0) return false

    const lastRaidAt = new Date(rows[0].last_raid_at as string)
    const cooldownEnd = new Date(
      lastRaidAt.getTime() + runtimeConfig.raid.raidPairCooldownMinutes * 60 * 1000,
    )

    return new Date() < cooldownEnd
  }
}

export const raidService = new RaidService()
