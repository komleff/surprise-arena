// LeaderboardService — рейтинг игроков по массе (Architecture FR-17)
// Ранжирование по весу DESC, фильтрация неактивных, позиции через ROW_NUMBER()

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'
import type { LeaderboardEntry } from '@surprise-arena/shared'

/** Конфигурация рейтинга (из balance.json → leaderboard) */
const LEADERBOARD_CONFIG = {
  leaderboardInactivityHours: 12,
} as const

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
  ): Promise<LeaderboardEntry[]> {
    const { leaderboardInactivityHours } = LEADERBOARD_CONFIG

    const { rows } = await this.pool.query(
      `SELECT
         ROW_NUMBER() OVER (ORDER BY weight DESC, created_at ASC) AS position,
         id AS profile_id,
         display_name,
         avatar_url,
         weight,
         league
       FROM surprise_egg_profiles
       WHERE last_active_at > NOW() - INTERVAL '1 hour' * $1
       ORDER BY weight DESC, created_at ASC
       LIMIT $2 OFFSET $3`,
      [leaderboardInactivityHours, limit, offset],
    )

    return rows.map((row) => this.mapEntry(row))
  }

  /**
   * Получить текущую позицию игрока в рейтинге.
   * Возвращает null, если игрок неактивен или не найден.
   */
  async getPosition(profileId: string): Promise<number | null> {
    const { leaderboardInactivityHours } = LEADERBOARD_CONFIG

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
    return rows[0].position as number
  }

  /**
   * Получить лидера рейтинга (для проверки щита лидера).
   * Возвращает null, если нет активных игроков.
   */
  async getTopPlayer(): Promise<{ id: string; weight: number } | null> {
    const { leaderboardInactivityHours } = LEADERBOARD_CONFIG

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
  private mapEntry(row: Record<string, unknown>): LeaderboardEntry {
    return {
      position: Number(row.position),
      profileId: row.profile_id as string,
      displayName: row.display_name as string,
      avatarUrl: (row.avatar_url as string | null) ?? undefined,
      weight: row.weight as number,
      league: row.league as LeaderboardEntry['league'],
      raidCost: this.calcRaidCost(Number(row.position)),
    }
  }

  /**
   * Рассчитать стоимость рейда по позиции цели (из balance.json → raid).
   * Пороги: top10 = 5, top11-50 = 4, top51-100 = 3, остальные = 2.
   */
  private calcRaidCost(position: number): number {
    if (position <= 10) return 5
    if (position <= 50) return 4
    if (position <= 100) return 3
    return 2
  }
}

export const leaderboardService = new LeaderboardService()
