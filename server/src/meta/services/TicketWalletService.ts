// TicketWalletService — управление боевыми билетами (Architecture 4.1)
// Lazy-регенерация, атомарное списание, покупки сверх максимума

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'

/** Конфигурация билетов (из balance.json → tickets) */
const TICKET_CONFIG = {
  maxTickets: 10,
  startTickets: 5,
  ticketRegenMinutes: 20,
} as const

/** Результат запроса баланса билетов */
export interface TicketBalance {
  count: number
  maxTickets: number
  nextRegenAt: string | null
}

export class TicketWalletService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  // ---------------------------------------------------------------------------
  // Чтение с lazy-регенерацией
  // ---------------------------------------------------------------------------

  /**
   * Получить количество билетов с учётом lazy-регенерации.
   * При каждом чтении пересчитываем: elapsed = NOW() - last_regen_at,
   * добавляем floor(elapsed / regenInterval) билетов до maxTickets,
   * обновляем last_regen_at.
   */
  async getTickets(profileId: string): Promise<TicketBalance> {
    const { maxTickets, ticketRegenMinutes } = TICKET_CONFIG

    // Атомарная lazy-регенерация одним запросом
    const { rows } = await this.pool.query(
      `UPDATE surprise_ticket_wallets
       SET
         count = LEAST(
           count + FLOOR(
             EXTRACT(EPOCH FROM (NOW() - last_regen_at)) / ($2 * 60)
           )::int,
           GREATEST(count, $3)
         ),
         last_regen_at = last_regen_at + (
           FLOOR(
             EXTRACT(EPOCH FROM (NOW() - last_regen_at)) / ($2 * 60)
           )::int * INTERVAL '1 minute' * $2
         )
       WHERE profile_id = $1
       RETURNING count, last_regen_at`,
      [profileId, ticketRegenMinutes, maxTickets],
    )

    if (rows.length === 0) {
      throw new Error(`Кошелёк билетов для профиля ${profileId} не найден`)
    }

    const count = rows[0].count as number
    const lastRegenAt = new Date(rows[0].last_regen_at as string)

    // Вычисляем время следующей регенерации (если не на максимуме)
    let nextRegenAt: string | null = null
    if (count < maxTickets) {
      const next = new Date(
        lastRegenAt.getTime() + ticketRegenMinutes * 60 * 1000,
      )
      nextRegenAt = next.toISOString()
    }

    return { count, maxTickets, nextRegenAt }
  }

  // ---------------------------------------------------------------------------
  // Списание
  // ---------------------------------------------------------------------------

  /**
   * Атомарное списание билетов.
   * UPDATE ... WHERE count >= cost RETURNING count — предотвращает двойное списание.
   * Возвращает false при нехватке билетов.
   */
  async deduct(profileId: string, cost: number): Promise<boolean> {
    // Сначала применяем lazy-регенерацию
    await this.getTickets(profileId)

    const { rows } = await this.pool.query(
      `UPDATE surprise_ticket_wallets
       SET count = count - $2
       WHERE profile_id = $1 AND count >= $2
       RETURNING count`,
      [profileId, cost],
    )

    return rows.length > 0
  }

  // ---------------------------------------------------------------------------
  // Пополнение
  // ---------------------------------------------------------------------------

  /**
   * Добавить билеты (покупка, награда).
   * Может превысить maxTickets — регенерация остановится на максимуме,
   * но покупки не ограничены.
   */
  async addTickets(profileId: string, amount: number): Promise<number> {
    const { rows } = await this.pool.query(
      `UPDATE surprise_ticket_wallets
       SET count = count + $2
       WHERE profile_id = $1
       RETURNING count`,
      [profileId, amount],
    )

    if (rows.length === 0) {
      throw new Error(`Кошелёк билетов для профиля ${profileId} не найден`)
    }

    return rows[0].count as number
  }

  /**
   * Возврат билетов (семантический алиас addTickets).
   * Используется при отмене боя / ошибке матчмейкинга.
   */
  async refund(profileId: string, amount: number): Promise<number> {
    return this.addTickets(profileId, amount)
  }
}

export const ticketWalletService = new TicketWalletService()
