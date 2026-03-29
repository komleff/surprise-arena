// RewardedAdService — обработка наград за просмотр рекламного видео (GDD 9.6)
// Проверка дневного лимита, начисление награды по типу.
// Все операции (проверка лимита + инкремент счётчика + начисление награды)
// выполняются в одной PostgreSQL-транзакции через единый PoolClient с блокировкой
// строки (FOR UPDATE), чтобы исключить гонку и обеспечить полную атомарность.

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'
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
   * Полностью атомарная транзакция через единый PoolClient:
   * блокировка строки → проверка лимита → инкремент → начисление награды → COMMIT.
   * Ни addTickets, ни updateWeight не вызываются — всё делается прямым SQL.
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
        `SELECT rewarded_claims_today, rewarded_reset_date, weight, league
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
      // pg возвращает DATE как Date объект — конвертируем для сравнения
      const today = new Date().toISOString().split('T')[0]
      const rawResetDate = rows[0].rewarded_reset_date
      const resetDate = rawResetDate instanceof Date
        ? rawResetDate.toISOString().split('T')[0]
        : String(rawResetDate)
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

      // Шаг 4: применяем награду по типу — прямой SQL через тот же client
      switch (rewardType) {
        case 'ticket': {
          // Атомарное начисление билета через транзакционный клиент.
          // Не вызываем ticketWalletService.addTickets(), чтобы не использовать
          // отдельное соединение из пула вне текущей транзакции.
          const { rowCount } = await client.query(
            `UPDATE surprise_ticket_wallets
             SET count = count + 1
             WHERE profile_id = $1`,
            [profileId],
          )
          if (rowCount === 0) {
            // Кошелёк билетов не найден — создаём (INSERT для устойчивости)
            await client.query(
              `INSERT INTO surprise_ticket_wallets (profile_id, count)
               VALUES ($1, 1)
               ON CONFLICT (profile_id) DO UPDATE SET count = surprise_ticket_wallets.count + 1`,
              [profileId],
            )
          }
          break
        }

        case 'mass_restore': {
          // Атомарное обновление массы через транзакционный клиент.
          // Используем weight + $delta прямо в SQL, чтобы исключить lost update.
          // Не вызываем eggProfileService.updateWeight(), чтобы все операции
          // шли через один PoolClient внутри BEGIN/COMMIT.
          const massRestoreGrams = runtimeConfig.leagues.minWeight

          const currentWeight = rows[0].weight as number
          const newWeight = currentWeight + massRestoreGrams

          // Рассчитываем лигу по двухпороговой модели
          const currentLeague = rows[0].league as string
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

      // Шаг 5: фиксируем транзакцию — все операции атомарны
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
