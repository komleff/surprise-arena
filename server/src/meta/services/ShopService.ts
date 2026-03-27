// ShopService — магазин покупок (Architecture 3.7-3.8)
// Покупка осколков за платформенную валюту, товаров за осколки, VIP-подписки.
// Идемпотентность через platform_tx_id в surprise_shop_transactions.
// Все операции покупки атомарны — BEGIN/COMMIT/ROLLBACK.

import { Pool, PoolClient } from 'pg'
import { getPostgresPool } from '../../db/pool'
import { premiumService } from './PremiumService'

// ---------------------------------------------------------------------------
// Каталог из balance.json → shop
// ---------------------------------------------------------------------------

/** Пакет осколков для покупки за платформенную валюту */
interface ShardPackage {
  skuId: string
  priceYans: number
  shards: number
}

/** Пакет билетов для покупки за осколки */
interface TicketPackage {
  skuId: string
  tickets: number
  priceShards: number
}

/** Каталог магазина */
export interface ShopCatalog {
  shardPackages: ShardPackage[]
  ticketPackages: TicketPackage[]
  hideResetPriceShards: number
}

/** Каталог загружается из конфигурации balance.json */
const SHOP_CATALOG: ShopCatalog = {
  shardPackages: [
    { skuId: 'shards_s', priceYans: 29, shards: 30 },
    { skuId: 'shards_m', priceYans: 99, shards: 115 },
    { skuId: 'shards_l', priceYans: 199, shards: 250 },
    { skuId: 'shards_xl', priceYans: 499, shards: 700 },
  ],
  ticketPackages: [
    { skuId: 'ticket_1', tickets: 1, priceShards: 8 },
    { skuId: 'ticket_5', tickets: 5, priceShards: 35 },
    { skuId: 'ticket_10', tickets: 10, priceShards: 60 },
  ],
  hideResetPriceShards: 25,
} as const

export class ShopService {
  private get pool(): Pool {
    return getPostgresPool()
  }

  // ---------------------------------------------------------------------------
  // Каталог
  // ---------------------------------------------------------------------------

  /** Получить каталог магазина */
  getCatalog(): ShopCatalog {
    return SHOP_CATALOG
  }

  // ---------------------------------------------------------------------------
  // Покупка осколков за платформенную валюту
  // ---------------------------------------------------------------------------

  /**
   * Купить осколки за платформенную валюту (Yandex Яны, VK Голоса и т.д.).
   * Атомарная операция: запись транзакции + начисление осколков в одной PG-транзакции.
   * Идемпотентность: platform_tx_id уникален — повторный вызов не дублирует начисление.
   *
   * @param profileId — ID профиля покупателя
   * @param skuId — SKU пакета осколков из каталога
   * @param platformTxId — ID платформенной транзакции (для идемпотентности)
   * @returns количество начисленных осколков
   */
  async buyShards(
    profileId: string,
    skuId: string,
    platformTxId: string,
  ): Promise<{ shardsGranted: number }> {
    // Ищем пакет в каталоге
    const pkg = SHOP_CATALOG.shardPackages.find((p) => p.skuId === skuId)
    if (!pkg) {
      throw new Error(`Неизвестный SKU пакета осколков: ${skuId}`)
    }

    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      // 1. Проверяем идемпотентность по platform_tx_id
      const existing = await client.query(
        `SELECT id, shards_granted FROM surprise_shop_transactions
         WHERE platform_tx_id = $1
         LIMIT 1`,
        [platformTxId],
      )

      // Дублирующая транзакция — возвращаем кэшированный результат
      if (existing.rows.length > 0) {
        await client.query('ROLLBACK')
        return { shardsGranted: existing.rows[0].shards_granted as number }
      }

      // 2. Записываем транзакцию магазина
      await client.query(
        `INSERT INTO surprise_shop_transactions
           (profile_id, platform_tx_id, sku_id, shards_granted, tickets_granted)
         VALUES ($1, $2, $3, $4, 0)`,
        [profileId, platformTxId, skuId, pkg.shards],
      )

      // 3. Начисляем осколки атомарно в той же транзакции
      await this.addShardsWithClient(
        client,
        profileId,
        pkg.shards,
        `shop:buy_shards:${skuId}`,
        `shop_shards_${platformTxId}`,
      )

      await client.query('COMMIT')
      return { shardsGranted: pkg.shards }
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  // ---------------------------------------------------------------------------
  // Покупка товаров за осколки
  // ---------------------------------------------------------------------------

  /**
   * Купить товар за осколки (билеты, сброс перезарядки укрытия).
   * Атомарная операция: списание осколков + выдача товара в одной PG-транзакции.
   * Идемпотентность через platform_tx_id (генерируется из idempotencyKey).
   *
   * @param profileId — ID профиля покупателя
   * @param itemId — ID товара (skuId билетов или 'hide_reset')
   * @param idempotencyKey — ключ идемпотентности (опционально)
   * @returns результат покупки
   */
  async buyItem(
    profileId: string,
    itemId: string,
    idempotencyKey?: string,
  ): Promise<{ success: boolean }> {
    // Сброс перезарядки укрытия
    if (itemId === 'hide_reset') {
      return this.buyHideReset(profileId, idempotencyKey)
    }

    // Пакет билетов
    const ticketPkg = SHOP_CATALOG.ticketPackages.find((p) => p.skuId === itemId)
    if (ticketPkg) {
      return this.buyTicketPackage(profileId, ticketPkg, idempotencyKey)
    }

    throw new Error(`Неизвестный товар: ${itemId}`)
  }

  /**
   * Купить пакет билетов за осколки.
   * Атомарная операция в одной PG-транзакции:
   * 1. Проверяем идемпотентность
   * 2. Записываем транзакцию магазина
   * 3. Списываем осколки
   * 4. Начисляем билеты
   */
  private async buyTicketPackage(
    profileId: string,
    pkg: TicketPackage,
    idempotencyKey?: string,
  ): Promise<{ success: boolean }> {
    // Формируем platform_tx_id из idempotencyKey
    const platformTxId = idempotencyKey ? `item_${idempotencyKey}` : null

    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      // 1. Проверяем идемпотентность, если ключ передан
      if (platformTxId) {
        const existing = await client.query(
          `SELECT id FROM surprise_shop_transactions
           WHERE platform_tx_id = $1
           LIMIT 1`,
          [platformTxId],
        )
        if (existing.rows.length > 0) {
          await client.query('ROLLBACK')
          return { success: true }
        }
      }

      // 2. Атомарное списание осколков (WHERE balance >= cost)
      const { rows: walletRows } = await client.query(
        `UPDATE surprise_shard_wallets
         SET balance = balance - $2,
             total_spent = total_spent + $2
         WHERE profile_id = $1 AND balance >= $2
         RETURNING balance`,
        [profileId, pkg.priceShards],
      )

      if (walletRows.length === 0) {
        await client.query('ROLLBACK')
        throw new Error('Недостаточно осколков')
      }

      // 3. Записываем транзакцию магазина
      await client.query(
        `INSERT INTO surprise_shop_transactions
           (profile_id, platform_tx_id, sku_id, shards_granted, tickets_granted)
         VALUES ($1, $2, $3, 0, $4)`,
        [profileId, platformTxId, pkg.skuId, pkg.tickets],
      )

      // 4. Начисляем билеты
      await client.query(
        `UPDATE surprise_ticket_wallets
         SET count = count + $2
         WHERE profile_id = $1`,
        [profileId, pkg.tickets],
      )

      await client.query('COMMIT')
      return { success: true }
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  /**
   * Купить сброс перезарядки укрытия за осколки.
   * Атомарная операция в одной PG-транзакции:
   * 1. Проверяем идемпотентность
   * 2. Записываем транзакцию магазина
   * 3. Списываем осколки
   * 4. Сбрасываем cooldown
   */
  private async buyHideReset(
    profileId: string,
    idempotencyKey?: string,
  ): Promise<{ success: boolean }> {
    const price = SHOP_CATALOG.hideResetPriceShards
    // Формируем platform_tx_id из idempotencyKey
    const platformTxId = idempotencyKey ? `item_${idempotencyKey}` : null

    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      // 1. Проверяем идемпотентность, если ключ передан
      if (platformTxId) {
        const existing = await client.query(
          `SELECT id FROM surprise_shop_transactions
           WHERE platform_tx_id = $1
           LIMIT 1`,
          [platformTxId],
        )
        if (existing.rows.length > 0) {
          await client.query('ROLLBACK')
          return { success: true }
        }
      }

      // 2. Атомарное списание осколков (WHERE balance >= cost)
      const { rows: walletRows } = await client.query(
        `UPDATE surprise_shard_wallets
         SET balance = balance - $2,
             total_spent = total_spent + $2
         WHERE profile_id = $1 AND balance >= $2
         RETURNING balance`,
        [profileId, price],
      )

      if (walletRows.length === 0) {
        await client.query('ROLLBACK')
        throw new Error('Недостаточно осколков')
      }

      // 3. Записываем транзакцию магазина
      await client.query(
        `INSERT INTO surprise_shop_transactions
           (profile_id, platform_tx_id, sku_id, shards_granted, tickets_granted)
         VALUES ($1, $2, 'hide_reset', 0, 0)`,
        [profileId, platformTxId],
      )

      // 4. Сбрасываем перезарядку укрытия
      await client.query(
        `UPDATE surprise_egg_profiles
         SET hide_cooldown_until = NULL, updated_at = NOW()
         WHERE id = $1`,
        [profileId],
      )

      await client.query('COMMIT')
      return { success: true }
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  // ---------------------------------------------------------------------------
  // Покупка VIP
  // ---------------------------------------------------------------------------

  /**
   * Купить VIP-подписку за платформенную валюту.
   * Атомарная операция: запись транзакции + выдача VIP в одной PG-транзакции.
   * Идемпотентность через platform_tx_id.
   *
   * @param profileId — ID профиля покупателя
   * @param skuId — SKU VIP-пакета
   * @param platformTxId — ID платформенной транзакции
   * @param durationHours — длительность VIP в часах
   */
  async buyVip(
    profileId: string,
    skuId: string,
    platformTxId: string,
    durationHours: number,
  ): Promise<void> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      // 1. Проверяем идемпотентность по platform_tx_id
      const existing = await client.query(
        `SELECT id FROM surprise_shop_transactions
         WHERE platform_tx_id = $1
         LIMIT 1`,
        [platformTxId],
      )

      // Дублирующая транзакция — пропускаем
      if (existing.rows.length > 0) {
        await client.query('ROLLBACK')
        return
      }

      // 2. Записываем транзакцию магазина
      await client.query(
        `INSERT INTO surprise_shop_transactions
           (profile_id, platform_tx_id, sku_id, shards_granted, tickets_granted)
         VALUES ($1, $2, $3, 0, 0)`,
        [profileId, platformTxId, skuId],
      )

      // 3. Выдаём VIP атомарно в той же транзакции
      await client.query(
        `UPDATE surprise_egg_profiles
         SET vip_until = GREATEST(COALESCE(vip_until, NOW()), NOW()) + INTERVAL '1 hour' * $2,
             updated_at = NOW()
         WHERE id = $1`,
        [profileId, durationHours],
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
  // Приватные методы
  // ---------------------------------------------------------------------------

  /**
   * Начислить осколки через переданный клиент транзакции.
   * Используется внутри атомарных операций покупки.
   */
  private async addShardsWithClient(
    client: PoolClient,
    profileId: string,
    amount: number,
    reason: string,
    referenceId: string,
  ): Promise<void> {
    // Записываем транзакцию осколков (идемпотентность через reference_id)
    const { rowCount } = await client.query(
      `INSERT INTO surprise_shard_transactions
         (profile_id, amount, reason, reference_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (reference_id) WHERE reference_id IS NOT NULL DO NOTHING`,
      [profileId, amount, reason, referenceId],
    )

    // Дублирующая операция — пропускаем обновление баланса
    if (rowCount === 0) return

    // Обновляем баланс и total_earned
    await client.query(
      `UPDATE surprise_shard_wallets
       SET balance = balance + $2,
           total_earned = total_earned + $2
       WHERE profile_id = $1`,
      [profileId, amount],
    )
  }
}

export const shopService = new ShopService()
