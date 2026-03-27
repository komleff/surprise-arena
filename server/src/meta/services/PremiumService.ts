// PremiumService — управление Premium/VIP временем (Architecture 4.1)
// Lazy evaluation, стекирование времени, приоритет VIP над Premium (GDD 9.6)

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'

/** Статус подписки игрока */
export interface PremiumStatus {
  isPremium: boolean
  isVip: boolean
  premiumUntil: string | null
  vipUntil: string | null
}

export class PremiumService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  // ---------------------------------------------------------------------------
  // Lazy evaluation статусов
  // ---------------------------------------------------------------------------

  /**
   * Проверить наличие премиума (Premium ИЛИ VIP).
   * VIP включает все привилегии Premium.
   */
  async isPremium(profileId: string): Promise<boolean> {
    const { rows } = await this.pool.query(
      `SELECT
         (premium_until IS NOT NULL AND premium_until > NOW()) OR
         (vip_until IS NOT NULL AND vip_until > NOW()) AS is_premium
       FROM surprise_egg_profiles
       WHERE id = $1`,
      [profileId],
    )

    if (rows.length === 0) {
      throw new Error(`Профиль ${profileId} не найден`)
    }

    return rows[0].is_premium as boolean
  }

  /** Проверить наличие VIP */
  async isVip(profileId: string): Promise<boolean> {
    const { rows } = await this.pool.query(
      `SELECT
         (vip_until IS NOT NULL AND vip_until > NOW()) AS is_vip
       FROM surprise_egg_profiles
       WHERE id = $1`,
      [profileId],
    )

    if (rows.length === 0) {
      throw new Error(`Профиль ${profileId} не найден`)
    }

    return rows[0].is_vip as boolean
  }

  // ---------------------------------------------------------------------------
  // Выдача Premium
  // ---------------------------------------------------------------------------

  /**
   * Выдать Premium-время.
   * premiumStackMode=extend: время добавляется к текущему.
   * Если VIP активен — время добавляется к vip_until (GDD 9.6: никогда не понижаем VIP до Premium).
   */
  async grantPremium(
    profileId: string,
    durationMinutes: number,
  ): Promise<void> {
    // Проверяем, активен ли VIP — если да, добавляем к VIP
    const isVipActive = await this.isVip(profileId)

    if (isVipActive) {
      // VIP активен — добавляем время к VIP (не понижаем до Premium)
      await this.pool.query(
        `UPDATE surprise_egg_profiles
         SET vip_until = vip_until + INTERVAL '1 minute' * $2,
             updated_at = NOW()
         WHERE id = $1`,
        [profileId, durationMinutes],
      )
    } else {
      // Стекирование: если premium_until ещё в будущем — добавляем к нему, иначе от NOW()
      // COALESCE вместо GREATEST — при NULL (первый грант) берём NOW()
      await this.pool.query(
        `UPDATE surprise_egg_profiles
         SET premium_until = GREATEST(COALESCE(premium_until, NOW()), NOW()) + INTERVAL '1 minute' * $2,
             updated_at = NOW()
         WHERE id = $1`,
        [profileId, durationMinutes],
      )
    }
  }

  // ---------------------------------------------------------------------------
  // Выдача VIP
  // ---------------------------------------------------------------------------

  /**
   * Выдать VIP-время.
   * Стекирование: время добавляется к текущему vip_until (если ещё активен).
   */
  async grantVip(profileId: string, durationHours: number): Promise<void> {
    // COALESCE вместо GREATEST — при NULL (первый грант) берём NOW()
    await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET vip_until = GREATEST(COALESCE(vip_until, NOW()), NOW()) + INTERVAL '1 hour' * $2,
           updated_at = NOW()
       WHERE id = $1`,
      [profileId, durationHours],
    )
  }

  // ---------------------------------------------------------------------------
  // Полный статус
  // ---------------------------------------------------------------------------

  /** Получить полный статус подписки */
  async getStatus(profileId: string): Promise<PremiumStatus> {
    const { rows } = await this.pool.query(
      `SELECT premium_until, vip_until
       FROM surprise_egg_profiles
       WHERE id = $1`,
      [profileId],
    )

    if (rows.length === 0) {
      throw new Error(`Профиль ${profileId} не найден`)
    }

    const now = new Date()
    const premiumUntil = rows[0].premium_until
      ? new Date(rows[0].premium_until as string)
      : null
    const vipUntil = rows[0].vip_until
      ? new Date(rows[0].vip_until as string)
      : null

    const isVipNow = vipUntil !== null && now < vipUntil
    const isPremiumNow =
      isVipNow || (premiumUntil !== null && now < premiumUntil)

    return {
      isPremium: isPremiumNow,
      isVip: isVipNow,
      premiumUntil: premiumUntil ? premiumUntil.toISOString() : null,
      vipUntil: vipUntil ? vipUntil.toISOString() : null,
    }
  }
}

export const premiumService = new PremiumService()
