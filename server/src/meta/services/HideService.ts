// HideService — механика укрытия (GDD 9.3)
// Покупка блоков укрытия (2ч каждый, макс 4 = 8ч), досрочный выход,
// cooldown 12ч, сброс перезарядки за осколки

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'
import { ticketWalletService } from './TicketWalletService'
import { runtimeConfig } from '../../config/ConfigLoader'

/** Результат покупки укрытия */
export interface HideResult {
  hideUntil: string
}

export class HideService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  // ---------------------------------------------------------------------------
  // Покупка укрытия
  // ---------------------------------------------------------------------------

  /**
   * Купить блоки укрытия.
   * Каждый блок = 2 часа, максимум 4 блока = 8 часов.
   * Стоимость: 1 билет за блок (через TicketWalletService).
   * Нельзя купить если уже в укрытии или на перезарядке.
   */
  async buyHide(profileId: string, blocks: number): Promise<HideResult> {
    // Валидация количества блоков
    if (blocks < 1 || blocks > Math.floor(runtimeConfig.shelter.maxHideDuration / runtimeConfig.shelter.hideStepHours)) {
      throw new Error(
        `Количество блоков должно быть от 1 до ${Math.floor(runtimeConfig.shelter.maxHideDuration / runtimeConfig.shelter.hideStepHours)}`,
      )
    }

    // Проверяем, не в укрытии ли уже
    const hidden = await this.isHidden(profileId)
    if (hidden) {
      throw new Error('Уже в укрытии')
    }

    // Проверяем cooldown
    const cooldownEnd = await this.getCooldownEnd(profileId)
    if (cooldownEnd && new Date() < new Date(cooldownEnd)) {
      throw new Error('Укрытие на перезарядке')
    }

    // Списываем билеты (cost = blocks * stepCost)
    const totalCost = blocks * runtimeConfig.shelter.hideStepCost
    const deducted = await ticketWalletService.deduct(profileId, totalCost)
    if (!deducted) {
      throw new Error('Недостаточно билетов')
    }

    // Устанавливаем hide_until и hide_cooldown_until
    const durationHours = blocks * runtimeConfig.shelter.hideStepHours
    const { rows } = await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET hide_until = NOW() + INTERVAL '1 hour' * $2,
           hide_cooldown_until = NOW() + INTERVAL '1 hour' * $2 + INTERVAL '1 hour' * $3,
           updated_at = NOW()
       WHERE id = $1
       RETURNING hide_until`,
      [profileId, durationHours, runtimeConfig.shelter.hideCooldownHours],
    )

    if (rows.length === 0) {
      throw new Error(`Профиль ${profileId} не найден`)
    }

    const hideUntil = new Date(rows[0].hide_until as string).toISOString()
    return { hideUntil }
  }

  // ---------------------------------------------------------------------------
  // Досрочный выход
  // ---------------------------------------------------------------------------

  /** Выйти из укрытия досрочно. Билеты не возвращаются. */
  async stopHide(profileId: string): Promise<void> {
    await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET hide_until = NULL, updated_at = NOW()
       WHERE id = $1`,
      [profileId],
    )
  }

  // ---------------------------------------------------------------------------
  // Проверки статусов
  // ---------------------------------------------------------------------------

  /** Игрок в укрытии? (lazy: проверяем hide_until в БД) */
  async isHidden(profileId: string): Promise<boolean> {
    const { rows } = await this.pool.query(
      `SELECT hide_until FROM surprise_egg_profiles WHERE id = $1`,
      [profileId],
    )

    if (rows.length === 0) return false

    const hideUntil = rows[0].hide_until
    if (!hideUntil) return false

    return new Date() < new Date(hideUntil as string)
  }

  /** Получить время окончания cooldown (null если cooldown не активен) */
  async getCooldownEnd(profileId: string): Promise<string | null> {
    const { rows } = await this.pool.query(
      `SELECT hide_cooldown_until FROM surprise_egg_profiles WHERE id = $1`,
      [profileId],
    )

    if (rows.length === 0) return null

    const cooldownUntil = rows[0].hide_cooldown_until
    if (!cooldownUntil) return null

    const cooldownDate = new Date(cooldownUntil as string)
    if (new Date() >= cooldownDate) return null

    return cooldownDate.toISOString()
  }

  // ---------------------------------------------------------------------------
  // Сброс перезарядки
  // ---------------------------------------------------------------------------

  /** Сбросить cooldown укрытия (для покупки за осколки в магазине) */
  async resetCooldown(profileId: string): Promise<void> {
    await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET hide_cooldown_until = NULL, updated_at = NOW()
       WHERE id = $1`,
      [profileId],
    )
  }
}

export const hideService = new HideService()
