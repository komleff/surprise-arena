// CollectionService — коллекция фигурок (GDD 10)
// Добавление фигурок, дубликаты, статистика коллекции

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'
import type { CollectionItem } from '@surprise-arena/shared'
import { Rarity } from '@surprise-arena/shared'

export class CollectionService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  // ---------------------------------------------------------------------------
  // Добавление фигурок
  // ---------------------------------------------------------------------------

  /**
   * Добавить фигурку в коллекцию.
   * Если фигурка с таким figurineId уже есть — помечаем как дубликат.
   */
  async addFigurine(
    profileId: string,
    figurineId: string,
    rarity: Rarity,
  ): Promise<void> {
    // Проверяем, есть ли уже такая фигурка
    const { rows: existing } = await this.pool.query(
      `SELECT id FROM surprise_collection
       WHERE profile_id = $1 AND figurine_id = $2
       LIMIT 1`,
      [profileId, figurineId],
    )

    const isDuplicate = existing.length > 0

    await this.pool.query(
      `INSERT INTO surprise_collection
         (profile_id, figurine_id, rarity, is_duplicate)
       VALUES ($1, $2, $3, $4)`,
      [profileId, figurineId, rarity, isDuplicate],
    )
  }

  // ---------------------------------------------------------------------------
  // Чтение коллекции
  // ---------------------------------------------------------------------------

  /** Получить все фигурки игрока */
  async getCollection(profileId: string): Promise<CollectionItem[]> {
    const { rows } = await this.pool.query(
      `SELECT * FROM surprise_collection
       WHERE profile_id = $1
       ORDER BY obtained_at DESC`,
      [profileId],
    )

    return rows.map((row) => this.mapRow(row))
  }

  // ---------------------------------------------------------------------------
  // Статистика
  // ---------------------------------------------------------------------------

  /** Получить общее и уникальное количество фигурок */
  async getCollectionStats(
    profileId: string,
  ): Promise<{ total: number; unique: number }> {
    const { rows } = await this.pool.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(DISTINCT figurine_id)::int AS unique_count
       FROM surprise_collection
       WHERE profile_id = $1`,
      [profileId],
    )

    return {
      total: rows[0]?.total ?? 0,
      unique: rows[0]?.unique_count ?? 0,
    }
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  /** Маппинг строки БД → CollectionItem */
  private mapRow(row: Record<string, unknown>): CollectionItem {
    // Безопасный парсинг даты — защита от null и невалидных значений
    let obtainedAt: string
    const parsed = row.obtained_at ? new Date(row.obtained_at as string) : null
    if (parsed && !isNaN(parsed.getTime())) {
      obtainedAt = parsed.toISOString()
    } else {
      obtainedAt = new Date().toISOString()
    }
    return {
      id: row.id as string,
      figurineId: row.figurine_id as string,
      rarity: row.rarity as Rarity,
      isDuplicate: row.is_duplicate as boolean,
      obtainedAt,
    }
  }
}

export const collectionService = new CollectionService()
