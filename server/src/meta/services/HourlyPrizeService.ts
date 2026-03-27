// HourlyPrizeService — ежечасное распределение призов (GDD 9.6, Architecture FR-15)
// Единственное исключение из lazy evaluation — использует setInterval.
// Топ-3 получают премиум-время, позиции 4-500 — осколки.

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'
import { getHourlyPrize } from '@surprise-arena/shared'
import type { HourlyPrizeEntry } from '@surprise-arena/shared'
import { leaderboardService } from './LeaderboardService'
import { premiumService } from './PremiumService'
import { shardWalletService } from './ShardWalletService'

/** Конфигурация ежечасного приза (из balance.json → hourlyPrize) */
const HOURLY_CONFIG = {
  intervalMinutes: 60,
  /** Призовая таблица в формате HourlyPrizeEntry (для getHourlyPrize) */
  prizes: [
    { maxPosition: 1, type: 'premium' as const, amount: 180 },
    { maxPosition: 2, type: 'premium' as const, amount: 120 },
    { maxPosition: 3, type: 'premium' as const, amount: 60 },
    { maxPosition: 10, type: 'shards' as const, amount: 5 },
    { maxPosition: 25, type: 'shards' as const, amount: 4 },
    { maxPosition: 50, type: 'shards' as const, amount: 3 },
    { maxPosition: 100, type: 'shards' as const, amount: 2 },
    { maxPosition: 200, type: 'shards' as const, amount: 1 },
    { maxPosition: 500, type: 'shards' as const, amount: 1 },
  ] satisfies HourlyPrizeEntry[],
} as const

export class HourlyPrizeService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  private intervalHandle: ReturnType<typeof setInterval> | null = null

  // ---------------------------------------------------------------------------
  // Управление таймером
  // ---------------------------------------------------------------------------

  /** Запустить периодическое распределение призов */
  start(): void {
    if (this.intervalHandle) return

    const intervalMs = HOURLY_CONFIG.intervalMinutes * 60 * 1000

    this.intervalHandle = setInterval(() => {
      this.distributeHourlyPrizes().catch((err) => {
        console.error('[HourlyPrize] Ошибка распределения призов:', err)
      })
    }, intervalMs)

    console.log(
      `[HourlyPrize] Таймер запущен: каждые ${HOURLY_CONFIG.intervalMinutes} мин`,
    )
  }

  /** Остановить периодическое распределение */
  stop(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle)
      this.intervalHandle = null
      console.log('[HourlyPrize] Таймер остановлен')
    }
  }

  // ---------------------------------------------------------------------------
  // Основная логика распределения
  // ---------------------------------------------------------------------------

  /**
   * Распределить ежечасные призы.
   * Снимок рейтинга → определение призов → идемпотентная запись.
   * Идемпотентность через hourBucket (YYYYMMDDHH) — уникальный ключ на профиль.
   */
  async distributeHourlyPrizes(): Promise<void> {
    const hourBucket = this.getHourBucket()

    // Получаем снимок рейтинга (топ-500 — максимальная позиция с призом)
    const leaderboard = await leaderboardService.getLeaderboard(500, 0)

    if (leaderboard.length === 0) {
      console.log('[HourlyPrize] Рейтинг пуст, пропускаем распределение')
      return
    }

    let distributed = 0

    for (const entry of leaderboard) {
      const prize = getHourlyPrize(entry.position, [...HOURLY_CONFIG.prizes])

      if (prize.type === 'none') continue

      // Идемпотентность: пропускаем если приз уже выдан в этом часе
      const alreadyAwarded = await this.checkAlreadyAwarded(
        entry.profileId,
        hourBucket,
      )
      if (alreadyAwarded) continue

      // Записываем приз в таблицу surprise_hourly_prizes (идемпотентно)
      const inserted = await this.insertPrizeRecord(
        entry.profileId,
        hourBucket,
        prize.type,
        prize.amount,
        entry.position,
      )
      if (!inserted) continue // Дубликат — ON CONFLICT

      // Выдаём приз
      if (prize.type === 'premium') {
        await premiumService.grantPremium(entry.profileId, prize.amount)
      } else if (prize.type === 'shards') {
        const referenceId = `hourly_${hourBucket}_${entry.profileId}`
        await shardWalletService.addShards(
          entry.profileId,
          prize.amount,
          'hourly_prize',
          referenceId,
        )
      }

      // Запись в журнал
      await this.writeJournalEntry(
        entry.profileId,
        prize.type,
        prize.amount,
        entry.position,
      )

      distributed++
    }

    console.log(
      `[HourlyPrize] Распределено призов: ${distributed} (bucket: ${hourBucket})`,
    )
  }

  // ---------------------------------------------------------------------------
  // Ключ часа
  // ---------------------------------------------------------------------------

  /** Формат текущего часа: YYYYMMDDHH */
  getHourBucket(): string {
    const now = new Date()
    const yyyy = now.getUTCFullYear()
    const mm = String(now.getUTCMonth() + 1).padStart(2, '0')
    const dd = String(now.getUTCDate()).padStart(2, '0')
    const hh = String(now.getUTCHours()).padStart(2, '0')
    return `${yyyy}${mm}${dd}${hh}`
  }

  // ---------------------------------------------------------------------------
  // Информация для UI
  // ---------------------------------------------------------------------------

  /**
   * Описание ожидаемого приза (текстовый формат для BootstrapHourlyPrize).
   * Возвращает null, если позиция за пределами призовой таблицы.
   */
  getExpectedPrizeDescription(position: number): string | null {
    const prize = getHourlyPrize(position, [...HOURLY_CONFIG.prizes])
    if (prize.type === 'none') return null

    if (prize.type === 'premium') {
      return `${prize.amount} мин. премиума`
    }
    return `${prize.amount} осколков`
  }

  /** Время следующего розыгрыша (ISO 8601) */
  getNextPrizeTime(): string {
    const now = new Date()
    const next = new Date(now)
    next.setUTCMinutes(0, 0, 0)
    next.setUTCHours(next.getUTCHours() + 1)
    return next.toISOString()
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  /** Проверить, выдан ли приз в текущем часе */
  private async checkAlreadyAwarded(
    profileId: string,
    hourBucket: string,
  ): Promise<boolean> {
    const { rows } = await this.pool.query(
      `SELECT 1 FROM surprise_hourly_prizes
       WHERE profile_id = $1 AND hour_bucket = $2
       LIMIT 1`,
      [profileId, hourBucket],
    )
    return rows.length > 0
  }

  /**
   * Записать приз в таблицу (идемпотентно через UNIQUE на profile_id + hour_bucket).
   * Возвращает true, если запись создана; false — дубликат.
   */
  private async insertPrizeRecord(
    profileId: string,
    hourBucket: string,
    prizeType: string,
    amount: number,
    position: number,
  ): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `INSERT INTO surprise_hourly_prizes
         (profile_id, hour_bucket, prize_type, prize_amount, position)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (profile_id, hour_bucket) DO NOTHING`,
      [profileId, hourBucket, prizeType, amount, position],
    )
    return (rowCount ?? 0) > 0
  }

  /** Записать событие в журнал */
  private async writeJournalEntry(
    profileId: string,
    prizeType: string,
    amount: number,
    position: number,
  ): Promise<void> {
    await this.pool.query(
      `INSERT INTO surprise_battle_log
         (profile_id, entry_type, meta)
       VALUES ($1, 'hourly_prize', $2::jsonb)`,
      [
        profileId,
        JSON.stringify({ prizeType, amount, position }),
      ],
    )
  }
}

export const hourlyPrizeService = new HourlyPrizeService()
