// LeaderboardService — рейтинг игроков по массе (Architecture FR-17)
// Ранжирование по весу DESC, фильтрация неактивных, позиции через ROW_NUMBER()

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'
import type { LeaderboardEntry } from '@surprise-arena/shared'
import { runtimeConfig } from '../../config/ConfigLoader'

export class LeaderboardService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  // ---------------------------------------------------------------------------
  // Публичные методы
  // ---------------------------------------------------------------------------

  /**
   * Получить рейтинг — топ игроков по массе.
   * Неактивные (last_active_at старше порога) исключаются.
   * Позиции нумеруются через ROW_NUMBER().
   */
  async getLeaderboard(
    limit: number = 50,
    offset: number = 0,
    requesterId?: string,
  ): Promise<LeaderboardEntry[]> {
    const { leaderboardInactivityHours } = runtimeConfig.leaderboard

    const { rows } = await this.pool.query(
      `SELECT
         ROW_NUMBER() OVER (ORDER BY weight DESC, created_at ASC) AS position,
         id AS profile_id,
         display_name,
         avatar_url,
         weight,
         league,
         hide_until,
         shield_until
       FROM surprise_egg_profiles
       WHERE last_active_at > NOW() - INTERVAL '1 hour' * $1
       ORDER BY weight DESC, created_at ASC
       LIMIT $2 OFFSET $3`,
      [leaderboardInactivityHours, limit, offset],
    )

    // Bulk-запрос per-pair cooldown для рейдов (fq0)
    const cooldownSet = new Set<string>()
    if (requesterId) {
      const cdMinutes = runtimeConfig.raid.raidPairCooldownMinutes
      const { rows: cdRows } = await this.pool.query(
        `SELECT defender_id FROM surprise_raid_cooldowns
         WHERE attacker_id = $1 AND last_raid_at > NOW() - INTERVAL '1 minute' * $2`,
        [requesterId, cdMinutes],
      )
      for (const r of cdRows) {
        cooldownSet.add(r.defender_id as string)
      }
    }

    return rows.map((row) => this.mapEntry(row, requesterId, cooldownSet))
  }

  /**
   * Получить текущую позицию игрока в рейтинге.
   * Возвращает null, если игрок неактивен или не найден.
   */
  async getPosition(profileId: string): Promise<number | null> {
    const { leaderboardInactivityHours } = runtimeConfig.leaderboard

    const { rows } = await this.pool.query(
      `SELECT position FROM (
         SELECT
           id,
           ROW_NUMBER() OVER (ORDER BY weight DESC, created_at ASC) AS position
         FROM surprise_egg_profiles
         WHERE last_active_at > NOW() - INTERVAL '1 hour' * $2
       ) AS ranked
       WHERE id = $1`,
      [profileId, leaderboardInactivityHours],
    )

    if (rows.length === 0) return null
    return Number(rows[0].position)
  }

  /**
   * Получить позицию игрока в Лиге сюрпризов (для редкости фигурки при разбивании).
   * Считает только активных игроков в league = 'surprise'.
   */
  async getSurprisePosition(profileId: string): Promise<number | null> {
    const { leaderboardInactivityHours } = runtimeConfig.leaderboard

    const { rows } = await this.pool.query(
      `SELECT position FROM (
         SELECT
           id,
           ROW_NUMBER() OVER (ORDER BY weight DESC, created_at ASC) AS position
         FROM surprise_egg_profiles
         WHERE league = 'surprise'
           AND last_active_at > NOW() - INTERVAL '1 hour' * $2
       ) AS ranked
       WHERE id = $1`,
      [profileId, leaderboardInactivityHours],
    )

    if (rows.length === 0) return null
    return Number(rows[0].position)
  }

  /**
   * Получить лидера рейтинга (для проверки щита лидера).
   * Возвращает null, если нет активных игроков.
   */
  async getTopPlayer(): Promise<{ id: string; weight: number } | null> {
    const { leaderboardInactivityHours } = runtimeConfig.leaderboard

    const { rows } = await this.pool.query(
      `SELECT id, weight
       FROM surprise_egg_profiles
       WHERE last_active_at > NOW() - INTERVAL '1 hour' * $1
       ORDER BY weight DESC, created_at ASC
       LIMIT 1`,
      [leaderboardInactivityHours],
    )

    if (rows.length === 0) return null
    return { id: rows[0].id as string, weight: rows[0].weight as number }
  }

  /**
   * Проверка неактивности — чистый хелпер.
   * Возвращает true, если игрок неактивен дольше порога.
   */
  isInactive(lastActiveAt: Date, thresholdHours: number): boolean {
    const thresholdMs = thresholdHours * 60 * 60 * 1000
    return Date.now() - lastActiveAt.getTime() > thresholdMs
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  /** Маппинг строки БД -> LeaderboardEntry */
  private mapEntry(
    row: Record<string, unknown>,
    requesterId?: string,
    cooldownSet?: Set<string>,
  ): LeaderboardEntry {
    const now = new Date()
    const profileId = row.profile_id as string

    return {
      position: Number(row.position),
      profileId,
      displayName: row.display_name as string,
      avatarUrl: (row.avatar_url as string | null) ?? undefined,
      weight: row.weight as number,
      league: row.league as LeaderboardEntry['league'],
      raidCost: this.calcRaidCost(Number(row.position)),
      isHidden: row.hide_until ? new Date(row.hide_until as string) > now : false,
      isShielded: row.shield_until ? new Date(row.shield_until as string) > now : false,
      isSelf: requesterId ? profileId === requesterId : undefined,
      hasCooldown: cooldownSet ? cooldownSet.has(profileId) : undefined,
    }
  }

  /**
   * Рассчитать стоимость рейда по позиции цели (из balance.json → raid).
   * Итерирует по runtimeConfig.raid.raidCostTiers для определения стоимости.
   */
  private calcRaidCost(position: number): number {
    for (const tier of runtimeConfig.raid.raidCostTiers) {
      if (position <= tier.maxPosition) {
        return tier.cost
      }
    }
    // Не должно произойти, но на всякий случай — минимальная стоимость
    return 2
  }
}

export const leaderboardService = new LeaderboardService()
