// EggProfileService — центральная сущность игрока (Architecture 2.2)
// CRUD профиля яйца, управление лигой, lazy evaluation статусов

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'
import { League } from '@surprise-arena/shared'
import { runtimeConfig } from '../../config/ConfigLoader'

/** Профиль яйца из БД */
export interface EggProfile {
  id: string
  platformId: string
  platformType: string
  displayName: string
  avatarUrl: string | null
  weight: number
  league: League
  hideUntil: Date | null
  hideCooldownUntil: Date | null
  shieldUntil: Date | null
  comebackMultiplier: number | null
  comebackWinsLeft: number | null
  comebackUntil: Date | null
  guestId: string | null
  premiumUntil: Date | null
  vipUntil: Date | null
  rewardedClaimsToday: number
  rewardedResetDate: string
  lastActiveAt: Date
  createdAt: Date
  updatedAt: Date
}

/** Параметры для создания профиля */
export interface CreateProfileParams {
  platformId: string
  platformType: string
  displayName: string
  avatarUrl?: string
  guestId?: string
}

/** Конфигурация лиг (из balance.json) */
interface LeagueThresholds {
  surpriseEnterThreshold: number
  surpriseExitThreshold: number
  minWeight: number
}

export class EggProfileService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  // ---------------------------------------------------------------------------
  // CRUD
  // ---------------------------------------------------------------------------

  /** Получить профиль по ID */
  async getById(id: string): Promise<EggProfile | null> {
    const { rows } = await this.pool.query(
      'SELECT * FROM surprise_egg_profiles WHERE id = $1',
      [id],
    )
    return rows.length > 0 ? this.mapRow(rows[0]) : null
  }

  /** Получить профиль по платформенному идентификатору */
  async getByPlatform(
    platformType: string,
    platformId: string,
  ): Promise<EggProfile | null> {
    const { rows } = await this.pool.query(
      'SELECT * FROM surprise_egg_profiles WHERE platform_type = $1 AND platform_id = $2',
      [platformType, platformId],
    )
    return rows.length > 0 ? this.mapRow(rows[0]) : null
  }

  /** Получить профиль по guest_id */
  async getByGuestId(guestId: string): Promise<EggProfile | null> {
    const { rows } = await this.pool.query(
      'SELECT * FROM surprise_egg_profiles WHERE guest_id = $1',
      [guestId],
    )
    return rows.length > 0 ? this.mapRow(rows[0]) : null
  }

  /** Создать новый профиль. Автоматически создаёт кошельки билетов и осколков. */
  async create(params: CreateProfileParams): Promise<EggProfile> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      // Стартовая масса из конфига (balance.json → leagues.startWeight)
      const startWeight = runtimeConfig.leagues.startWeight

      const { rows } = await client.query(
        `INSERT INTO surprise_egg_profiles
           (platform_id, platform_type, display_name, avatar_url, guest_id, weight)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          params.platformId,
          params.platformType,
          params.displayName,
          params.avatarUrl ?? null,
          params.guestId ?? null,
          startWeight,
        ],
      )

      const profileId = rows[0].id

      // Создаём кошельки билетов и осколков
      await client.query(
        'INSERT INTO surprise_ticket_wallets (profile_id) VALUES ($1)',
        [profileId],
      )
      await client.query(
        'INSERT INTO surprise_shard_wallets (profile_id) VALUES ($1)',
        [profileId],
      )

      await client.query('COMMIT')
      return this.mapRow(rows[0])
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  // ---------------------------------------------------------------------------
  // Масса и лига
  // ---------------------------------------------------------------------------

  /** Обновить массу игрока. Автоматически пересчитывает лигу с учётом гистерезиса. */
  async updateWeight(
    id: string,
    newWeight: number,
    thresholds: LeagueThresholds,
  ): Promise<EggProfile> {
    // Масса не может быть ниже минимальной
    const clampedWeight = Math.max(newWeight, thresholds.minWeight)

    // Читаем текущую лигу из БД для корректного гистерезиса
    const { rows: currentRows } = await this.pool.query(
      'SELECT league FROM surprise_egg_profiles WHERE id = $1',
      [id],
    )
    const currentLeague = currentRows.length > 0
      ? (currentRows[0].league as League)
      : undefined

    const newLeague = this.calcLeague(clampedWeight, thresholds, currentLeague)

    const { rows } = await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET weight = $2, league = $3, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, clampedWeight, newLeague],
    )

    if (rows.length === 0) {
      throw new Error(`Профиль ${id} не найден`)
    }
    return this.mapRow(rows[0])
  }

  /**
   * Рассчитать лигу по двухпороговой модели (Architecture, FR-01).
   * Вход в Лигу сюрпризов: >= surpriseEnterThreshold.
   * Выход: < surpriseExitThreshold.
   * Буферная зона [exitThreshold, enterThreshold) — лига не меняется.
   */
  calcLeague(
    weight: number,
    thresholds: LeagueThresholds,
    currentLeague?: League,
  ): League {
    if (weight >= thresholds.surpriseEnterThreshold) {
      return League.Surprise
    }
    if (weight < thresholds.surpriseExitThreshold) {
      return League.Growth
    }
    // Буферная зона — сохраняем текущую лигу (гистерезис)
    return currentLeague ?? League.Growth
  }

  // ---------------------------------------------------------------------------
  // Lazy evaluation статусов
  // ---------------------------------------------------------------------------

  /** Игрок укрыт? (lazy: проверяем hide_until) */
  isHidden(profile: EggProfile): boolean {
    if (!profile.hideUntil) return false
    return new Date() < profile.hideUntil
  }

  /** Игрок под щитом лидера? (lazy: проверяем shield_until) */
  isShielded(profile: EggProfile): boolean {
    if (!profile.shieldUntil) return false
    return new Date() < profile.shieldUntil
  }

  /** У игрока активен comeback buff? (lazy: проверяем comeback_until и wins_left) */
  isComebackActive(profile: EggProfile): boolean {
    if (!profile.comebackUntil || !profile.comebackWinsLeft) return false
    return new Date() < profile.comebackUntil && profile.comebackWinsLeft > 0
  }

  /** Игрок имеет премиум? (lazy: проверяем premium_until или vip_until) */
  isPremium(profile: EggProfile): boolean {
    const now = new Date()
    if (profile.vipUntil && now < profile.vipUntil) return true
    if (profile.premiumUntil && now < profile.premiumUntil) return true
    return false
  }

  /** Игрок имеет VIP? (lazy: проверяем vip_until) */
  isVip(profile: EggProfile): boolean {
    if (!profile.vipUntil) return false
    return new Date() < profile.vipUntil
  }

  // ---------------------------------------------------------------------------
  // Щит лидера
  // ---------------------------------------------------------------------------

  /** Установить щит лидера (FR-12) */
  async setShield(id: string, durationMinutes: number): Promise<void> {
    await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET shield_until = NOW() + INTERVAL '1 minute' * $2, updated_at = NOW()
       WHERE id = $1`,
      [id, durationMinutes],
    )
  }

  /** Снять щит лидера (при атаке) */
  async removeShield(id: string): Promise<void> {
    await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET shield_until = NULL, updated_at = NOW()
       WHERE id = $1`,
      [id],
    )
  }

  // ---------------------------------------------------------------------------
  // Comeback buff
  // ---------------------------------------------------------------------------

  /** Активировать усиление после разбивания (FR-13) */
  async activateComeback(
    id: string,
    multiplier: number,
    fights: number,
    timeoutMinutes: number,
  ): Promise<void> {
    await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET comeback_multiplier = $2,
           comeback_wins_left = $3,
           comeback_until = NOW() + INTERVAL '1 minute' * $4,
           updated_at = NOW()
       WHERE id = $1`,
      [id, multiplier, fights, timeoutMinutes],
    )
  }

  /** Уменьшить счётчик побед с усилением. Деактивировать если 0. */
  async decrementComebackWins(id: string): Promise<void> {
    await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET comeback_wins_left = GREATEST(comeback_wins_left - 1, 0),
           updated_at = NOW()
       WHERE id = $1`,
      [id],
    )
  }

  /** Сбросить усиление */
  async clearComeback(id: string): Promise<void> {
    await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET comeback_multiplier = NULL,
           comeback_wins_left = NULL,
           comeback_until = NULL,
           updated_at = NOW()
       WHERE id = $1`,
      [id],
    )
  }

  // ---------------------------------------------------------------------------
  // Активность
  // ---------------------------------------------------------------------------

  /** Обновить время последней активности (для фильтрации неактивных) */
  async touchActivity(id: string): Promise<void> {
    await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET last_active_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [id],
    )
  }

  /** Привязать гостевой профиль к платформенному аккаунту */
  async bindToPlatform(
    id: string,
    platformType: string,
    platformId: string,
    displayName: string,
    avatarUrl?: string,
  ): Promise<EggProfile> {
    const { rows } = await this.pool.query(
      `UPDATE surprise_egg_profiles
       SET platform_type = $2, platform_id = $3,
           display_name = $4, avatar_url = $5,
           guest_id = NULL, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, platformType, platformId, displayName, avatarUrl ?? null],
    )
    if (rows.length === 0) {
      throw new Error(`Профиль ${id} не найден`)
    }
    return this.mapRow(rows[0])
  }

  // ---------------------------------------------------------------------------
  // Рекламное видео
  // ---------------------------------------------------------------------------

  /**
   * Проверить и обновить счётчик рекламных видео за день.
   * Возвращает true, если инкремент произошёл (лимит не достигнут).
   * CTE возвращает старое значение, UPDATE атомарно инкрементирует,
   * сравнение old_claims vs new_claims показывает, был ли инкремент.
   */
  async checkAndIncrementRewardedClaims(
    id: string,
    maxPerDay: number,
  ): Promise<boolean> {
    const today = new Date().toISOString().split('T')[0]

    // CTE: читаем старое значение, UPDATE инкрементирует, RETURNING показывает оба
    const { rows } = await this.pool.query(
      `WITH old AS (
         SELECT rewarded_claims_today AS old_claims,
                rewarded_reset_date AS old_date
         FROM surprise_egg_profiles
         WHERE id = $1
       )
       UPDATE surprise_egg_profiles p
       SET rewarded_claims_today = CASE
             WHEN (SELECT old_date FROM old) < $2::date THEN 1
             WHEN (SELECT old_claims FROM old) < $3 THEN (SELECT old_claims FROM old) + 1
             ELSE (SELECT old_claims FROM old)
           END,
           rewarded_reset_date = $2::date,
           updated_at = NOW()
       WHERE p.id = $1
       RETURNING rewarded_claims_today,
                 (SELECT old_claims FROM old) AS old_claims,
                 (SELECT old_date FROM old) AS old_date`,
      [id, today, maxPerDay],
    )

    if (rows.length === 0) return false

    // Инкремент произошёл, если новое значение отличается от старого
    const oldClaims = rows[0].old_claims as number
    const newClaims = rows[0].rewarded_claims_today as number
    return newClaims !== oldClaims
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  /** Маппинг строки БД → EggProfile */
  private mapRow(row: Record<string, unknown>): EggProfile {
    return {
      id: row.id as string,
      platformId: row.platform_id as string,
      platformType: row.platform_type as string,
      displayName: row.display_name as string,
      avatarUrl: row.avatar_url as string | null,
      weight: row.weight as number,
      league: row.league as League,
      hideUntil: row.hide_until ? new Date(row.hide_until as string) : null,
      hideCooldownUntil: row.hide_cooldown_until
        ? new Date(row.hide_cooldown_until as string)
        : null,
      shieldUntil: row.shield_until
        ? new Date(row.shield_until as string)
        : null,
      comebackMultiplier: row.comeback_multiplier as number | null,
      comebackWinsLeft: row.comeback_wins_left as number | null,
      comebackUntil: row.comeback_until
        ? new Date(row.comeback_until as string)
        : null,
      guestId: row.guest_id as string | null,
      premiumUntil: row.premium_until
        ? new Date(row.premium_until as string)
        : null,
      vipUntil: row.vip_until ? new Date(row.vip_until as string) : null,
      rewardedClaimsToday: row.rewarded_claims_today as number,
      rewardedResetDate: row.rewarded_reset_date as string,
      lastActiveAt: new Date(row.last_active_at as string),
      createdAt: new Date(row.created_at as string),
      updatedAt: new Date(row.updated_at as string),
    }
  }
}

export const eggProfileService = new EggProfileService()
