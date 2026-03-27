// ShardWalletService — управление хард-валютой (осколки) (Architecture 4.1)
// Идемпотентные операции через reference_id, атомарное списание, лог транзакций

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'

/** Транзакция осколков из БД */
export interface ShardTransaction {
  id: string
  profileId: string
  amount: number
  reason: string
  referenceId: string | null
  createdAt: Date
}

export class ShardWalletService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  // ---------------------------------------------------------------------------
  // Чтение
  // ---------------------------------------------------------------------------

  /** Получить текущий баланс осколков */
  async getBalance(profileId: string): Promise<number> {
    const { rows } = await this.pool.query(
      'SELECT balance FROM surprise_shard_wallets WHERE profile_id = $1',
      [profileId],
    )

    if (rows.length === 0) {
      throw new Error(`Кошелёк осколков для профиля ${profileId} не найден`)
    }

    return rows[0].balance as number
  }

  // ---------------------------------------------------------------------------
  // Начисление
  // ---------------------------------------------------------------------------

  /**
   * Начислить осколки.
   * Идемпотентность: если передан referenceId, повторный вызов с тем же
   * referenceId не создаст дублирующую запись (UNIQUE index).
   * Возвращает новый баланс.
   */
  async addShards(
    profileId: string,
    amount: number,
    reason: string,
    referenceId?: string,
  ): Promise<number> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      // Записываем транзакцию (идемпотентность через ON CONFLICT на reference_id)
      if (referenceId) {
        const { rowCount } = await client.query(
          `INSERT INTO surprise_shard_transactions
             (profile_id, amount, reason, reference_id)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (reference_id) WHERE reference_id IS NOT NULL DO NOTHING`,
          [profileId, amount, reason, referenceId],
        )

        // Если запись уже существует — дублирующая операция, возвращаем текущий баланс
        if (rowCount === 0) {
          await client.query('ROLLBACK')
          return this.getBalance(profileId)
        }
      } else {
        await client.query(
          `INSERT INTO surprise_shard_transactions
             (profile_id, amount, reason)
           VALUES ($1, $2, $3)`,
          [profileId, amount, reason],
        )
      }

      // Обновляем баланс и total_earned
      const { rows } = await client.query(
        `UPDATE surprise_shard_wallets
         SET balance = balance + $2,
             total_earned = total_earned + $2
         WHERE profile_id = $1
         RETURNING balance`,
        [profileId, amount],
      )

      if (rows.length === 0) {
        throw new Error(`Кошелёк осколков для профиля ${profileId} не найден`)
      }

      await client.query('COMMIT')
      return rows[0].balance as number
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  // ---------------------------------------------------------------------------
  // Списание
  // ---------------------------------------------------------------------------

  /**
   * Потратить осколки.
   * Атомарное списание: UPDATE ... WHERE balance >= amount.
   * Идемпотентность через reference_id.
   * Возвращает false при нехватке средств.
   */
  async spendShards(
    profileId: string,
    amount: number,
    reason: string,
    referenceId?: string,
  ): Promise<boolean> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      // Записываем транзакцию (отрицательная сумма для расходов)
      if (referenceId) {
        const { rowCount } = await client.query(
          `INSERT INTO surprise_shard_transactions
             (profile_id, amount, reason, reference_id)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (reference_id) WHERE reference_id IS NOT NULL DO NOTHING`,
          [profileId, -amount, reason, referenceId],
        )

        // Дублирующая операция — считаем успехом (идемпотентность)
        if (rowCount === 0) {
          await client.query('ROLLBACK')
          return true
        }
      } else {
        await client.query(
          `INSERT INTO surprise_shard_transactions
             (profile_id, amount, reason)
           VALUES ($1, $2, $3)`,
          [profileId, -amount, reason],
        )
      }

      // Атомарное списание — WHERE balance >= amount предотвращает отрицательный баланс
      const { rows } = await client.query(
        `UPDATE surprise_shard_wallets
         SET balance = balance - $2,
             total_spent = total_spent + $2
         WHERE profile_id = $1 AND balance >= $2
         RETURNING balance`,
        [profileId, amount],
      )

      if (rows.length === 0) {
        // Нехватка средств — откатываем транзакцию (включая запись в лог)
        await client.query('ROLLBACK')
        return false
      }

      await client.query('COMMIT')
      return true
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  // ---------------------------------------------------------------------------
  // История транзакций
  // ---------------------------------------------------------------------------

  /** Получить последние N транзакций */
  async getTransactions(
    profileId: string,
    limit: number = 20,
  ): Promise<ShardTransaction[]> {
    const { rows } = await this.pool.query(
      `SELECT * FROM surprise_shard_transactions
       WHERE profile_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [profileId, limit],
    )

    return rows.map((row) => this.mapTransaction(row))
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  /** Маппинг строки БД → ShardTransaction */
  private mapTransaction(row: Record<string, unknown>): ShardTransaction {
    return {
      id: row.id as string,
      profileId: row.profile_id as string,
      amount: row.amount as number,
      reason: row.reason as string,
      referenceId: row.reference_id as string | null,
      createdAt: new Date(row.created_at as string),
    }
  }
}

export const shardWalletService = new ShardWalletService()
