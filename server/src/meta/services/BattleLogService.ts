// BattleLogService — журнал событий игрока (Architecture 4.1 — surprise_battle_log)
// Запись результатов боёв, ежечасных призов, системных уведомлений
// Ограничение 50 записей на профиль, lazy-чтение, пометка прочитанными

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'
import type { JournalEntry } from '@surprise-arena/shared'
import { JournalEntryType } from '@surprise-arena/shared'
import { runtimeConfig } from '../../config/ConfigLoader'

/** Параметры новой записи журнала */
export interface BattleLogEntry {
  duelId?: string
  entryType: JournalEntryType
  opponentId?: string
  opponentName?: string
  weightDelta?: number
  meta?: Record<string, unknown>
  canRevenge?: boolean
}

export class BattleLogService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  // ---------------------------------------------------------------------------
  // Запись
  // ---------------------------------------------------------------------------

  /**
   * Добавить запись в журнал.
   * После вставки удаляем самые старые записи, если превышен лимит (50).
   */
  async addEntry(profileId: string, entry: BattleLogEntry): Promise<void> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      // Вставляем новую запись
      await client.query(
        `INSERT INTO surprise_battle_log
           (profile_id, duel_id, entry_type, opponent_id, opponent_name,
            weight_delta, meta, can_revenge)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          profileId,
          entry.duelId ?? null,
          entry.entryType,
          entry.opponentId ?? null,
          entry.opponentName ?? null,
          entry.weightDelta ?? null,
          entry.meta ? JSON.stringify(entry.meta) : null,
          entry.canRevenge ?? false,
        ],
      )

      // Удаляем записи сверх лимита (оставляем только runtimeConfig.leaderboard.battleLogMaxEntries самых новых)
      await client.query(
        `DELETE FROM surprise_battle_log
         WHERE profile_id = $1
           AND id NOT IN (
             SELECT id FROM surprise_battle_log
             WHERE profile_id = $1
             ORDER BY created_at DESC
             LIMIT $2
           )`,
        [profileId, runtimeConfig.leaderboard.battleLogMaxEntries],
      )

      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  // ---------------------------------------------------------------------------
  // Чтение
  // ---------------------------------------------------------------------------

  /** Получить последние N записей журнала (по умолчанию все, сортировка — новые первыми) */
  async getLog(profileId: string, limit?: number): Promise<JournalEntry[]> {
    const effectiveLimit = limit ?? runtimeConfig.leaderboard.battleLogMaxEntries
    const { rows } = await this.pool.query(
      `SELECT * FROM surprise_battle_log
       WHERE profile_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [profileId, effectiveLimit],
    )

    return rows.map((row) => this.mapRow(row))
  }

  // ---------------------------------------------------------------------------
  // Прочтение
  // ---------------------------------------------------------------------------

  /** Пометить записи как прочитанные */
  async markRead(profileId: string, entryIds: string[]): Promise<void> {
    if (entryIds.length === 0) return

    await this.pool.query(
      `UPDATE surprise_battle_log
       SET is_read = TRUE
       WHERE profile_id = $1 AND id = ANY($2::uuid[])`,
      [profileId, entryIds],
    )
  }

  /** Получить количество непрочитанных записей */
  async getUnreadCount(profileId: string): Promise<number> {
    const { rows } = await this.pool.query(
      `SELECT COUNT(*)::int AS cnt
       FROM surprise_battle_log
       WHERE profile_id = $1 AND is_read = FALSE`,
      [profileId],
    )

    return rows[0]?.cnt ?? 0
  }

  // ---------------------------------------------------------------------------
  // Реванш
  // ---------------------------------------------------------------------------

  /**
   * Проверить, доступен ли ответный рейд по записи журнала.
   * profileId обязателен для проверки ownership — запись должна принадлежать запрашивающему.
   */
  async canRevenge(
    logEntryId: string,
    profileId?: string,
  ): Promise<{ canRevenge: boolean; opponentId: string | null }> {
    const { rows } = await this.pool.query(
      `SELECT can_revenge, opponent_id, profile_id
       FROM surprise_battle_log
       WHERE id = $1`,
      [logEntryId],
    )

    // Проверка ownership: запись должна принадлежать запрашивающему
    if (rows.length > 0 && profileId && rows[0].profile_id !== profileId) {
      return { canRevenge: false, opponentId: null }
    }

    if (rows.length === 0) {
      return { canRevenge: false, opponentId: null }
    }

    return {
      canRevenge: rows[0].can_revenge as boolean,
      opponentId: rows[0].opponent_id as string | null,
    }
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  /** Маппинг строки БД → JournalEntry */
  private mapRow(row: Record<string, unknown>): JournalEntry {
    return {
      id: row.id as string,
      entryType: row.entry_type as JournalEntryType,
      duelId: row.duel_id as string | undefined,
      opponentId: row.opponent_id as string | undefined,
      opponentName: row.opponent_name as string | undefined,
      weightDelta: row.weight_delta as number | undefined,
      meta: row.meta as Record<string, unknown> | undefined,
      isRead: row.is_read as boolean,
      canRevenge: row.can_revenge as boolean,
      createdAt: new Date(row.created_at as string).toISOString(),
    }
  }
}

export const battleLogService = new BattleLogService()
