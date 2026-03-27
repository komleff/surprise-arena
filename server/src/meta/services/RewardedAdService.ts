// RewardedAdService — обработка наград за просмотр рекламного видео (GDD 9.6)
// Проверка дневного лимита, начисление награды по типу.
// Все операции выполняются в одной PostgreSQL-транзакции с блокировкой строки (FOR UPDATE),
// чтобы исключить гонку на последнем слоте дневного лимита.

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'
import { ticketWalletService } from './TicketWalletService'
import { runtimeConfig } from '../../config/ConfigLoader'

/** Допустимые типы наград за рекламу (loss_reduce — не claimable, применяется в бою) */
export type RewardType = 'ticket' | 'mass_restore'

/** Результат попытки получить награду */
export interface RewardClaimResult {
  success: boolean
  error?: string
}

export class RewardedAdService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  /**
   * Обработать награду за просмотр рекламы.
   * Атомарная транзакция: блокировка строки → проверка лимита → инкремент → награда.
   *
   * @param profileId  — ID профиля игрока
   * @param rewardType — тип награды (ticket / mass_restore)
   * @param maxPerDay  — максимальное количество просмотров в день
   * @returns результат: success + опциональная ошибка
   */
  async claimReward(
    profileId: string,
    rewardType: RewardType,
    maxPerDay: number,
  ): Promise<RewardClaimResult> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      // Шаг 1: блокируем строку профиля (FOR UPDATE) — никто не изменит счётчик параллельно
      const { rows } = await client.query(
        `SELECT rewarded_claims_today, rewarded_reset_date
         FROM surprise_egg_profiles
         WHERE id = $1
         FOR UPDATE`,
        [profileId],
      )

      if (rows.length === 0) {
        await client.query('ROLLBACK')
        return { success: false, error: 'profile_not_found' }
      }

      // Шаг 2: проверяем дневной лимит (с учётом сброса даты)
      const today = new Date().toISOString().split('T')[0]
      const resetDate = rows[0].rewarded_reset_date as string
      const claimsToday = resetDate === today
        ? (rows[0].rewarded_claims_today as number)
        : 0

      if (claimsToday >= maxPerDay) {
        await client.query('ROLLBACK')
        return { success: false, error: 'daily_limit' }
      }

      // Шаг 3: инкрементируем счётчик ДО применения награды (атомарно с проверкой)
      const newClaims = claimsToday + 1
      await client.query(
        `UPDATE surprise_egg_profiles
         SET rewarded_claims_today = $2,
             rewarded_reset_date = $3::date,
             updated_at = NOW()
         WHERE id = $1`,
        [profileId, newClaims, today],
      )

      // Шаг 4: применяем награду по типу
      switch (rewardType) {
        case 'ticket': {
          await ticketWalletService.addTickets(profileId, 1)
          break
        }

        case 'mass_restore': {
          // Упрощённая версия: добавляем фиксированное количество граммов
          // Полноценное восстановление 50% последней потери — в Phase 1
          const massRestoreGrams = runtimeConfig.leagues.minWeight

          // Получаем текущую массу (профиль уже заблокирован)
          const { rows: profileRows } = await client.query(
            `SELECT weight, league FROM surprise_egg_profiles WHERE id = $1`,
            [profileId],
          )
          const currentWeight = profileRows[0].weight as number
          const newWeight = currentWeight + massRestoreGrams

          // Рассчитываем лигу по двухпороговой модели
          const currentLeague = profileRows[0].league as string
          let newLeague = currentLeague
          if (newWeight >= runtimeConfig.leagues.surpriseEnterThreshold) {
            newLeague = 'surprise'
          } else if (newWeight < runtimeConfig.leagues.surpriseExitThreshold) {
            newLeague = 'growth'
          }

          await client.query(
            `UPDATE surprise_egg_profiles
             SET weight = $2, league = $3, updated_at = NOW()
             WHERE id = $1`,
            [profileId, newWeight, newLeague],
          )
          break
        }
      }

      // Шаг 5: фиксируем транзакцию
      await client.query('COMMIT')
      return { success: true }
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }
}

export const rewardedAdService = new RewardedAdService()
