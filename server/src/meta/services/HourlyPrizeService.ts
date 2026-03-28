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
import { runtimeConfig } from '../../config/ConfigLoader'

export class HourlyPrizeService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  private timeoutHandle: ReturnType<typeof setTimeout> | null = null
  private intervalHandle: ReturnType<typeof setInterval> | null = null

  // ---------------------------------------------------------------------------
  // Управление таймером
  // ---------------------------------------------------------------------------

  /** Запустить периодическое распределение призов, выровненное по границе часа */
  start(): void {
    if (this.timeoutHandle || this.intervalHandle) return

    const now = new Date()
    // Используем UTC для согласованности с getHourBucket() и getNextPrizeTime()
    const msToNextHour =
      (60 - now.getUTCMinutes()) * 60_000 -
      now.getUTCSeconds() * 1_000 -
      now.getUTCMilliseconds()

    const intervalMs = 3_600_000 // 1 час

    // Первый тик — точно на границе следующего часа (XX:00:00)
    this.timeoutHandle = setTimeout(() => {
      this.timeoutHandle = null

      this.distributeHourlyPrizes().catch((err) => {
        console.error('[HourlyPrize] Ошибка распределения призов:', err)
      })

      // Последующие тики — каждый час
      this.intervalHandle = setInterval(() => {
        this.distributeHourlyPrizes().catch((err) => {
          console.error('[HourlyPrize] Ошибка распределения призов:', err)
        })
      }, intervalMs)
    }, msToNextHour)

    console.log(
      `[HourlyPrize] Таймер запущен: первый тик через ${Math.round(msToNextHour / 1000)} с, далее каждый час`,
    )
  }

  /** Остановить периодическое распределение */
  stop(): void {
    if (this.timeoutHandle) {
      clearTimeout(this.timeoutHandle)
      this.timeoutHandle = null
    }
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle)
      this.intervalHandle = null
    }
    console.log('[HourlyPrize] Таймер остановлен')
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
      const prize = getHourlyPrize(entry.position, this.buildPrizeTiers())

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
    const prize = getHourlyPrize(position, this.buildPrizeTiers())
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

  /**
   * Собрать призовую таблицу из runtimeConfig.prizes.
   * Премиум-призы для позиций 1-3, далее осколки из hourlyShardTiers.
   */
  private buildPrizeTiers(): HourlyPrizeEntry[] {
    const { prizes } = runtimeConfig
    const tiers: HourlyPrizeEntry[] = []

    // Премиум-призы для топ-3
    if (prizes.hourlyPremiumPrize_1 > 0) {
      tiers.push({ maxPosition: 1, type: 'premium', amount: prizes.hourlyPremiumPrize_1 })
    }
    if (prizes.hourlyPremiumPrize_2 > 0) {
      tiers.push({ maxPosition: 2, type: 'premium', amount: prizes.hourlyPremiumPrize_2 })
    }
    if (prizes.hourlyPremiumPrize_3 > 0) {
      tiers.push({ maxPosition: 3, type: 'premium', amount: prizes.hourlyPremiumPrize_3 })
    }

    // Осколки по позициям из конфигурации
    for (const tier of prizes.hourlyShardTiers) {
      tiers.push({ maxPosition: tier.maxPosition, type: 'shards', amount: tier.shards })
    }

    return tiers
  }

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
