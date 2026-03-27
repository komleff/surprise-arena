// ShopService — магазин покупок (Architecture 3.7-3.8)
// Покупка осколков за платформенную валюту, товаров за осколки, VIP-подписки.
// Идемпотентность через platformTxId / idempotencyKey в surprise_shop_transactions.

import { Pool } from 'pg'
import { getPostgresPool } from '../../db/pool'
import { shardWalletService } from './ShardWalletService'
import { ticketWalletService } from './TicketWalletService'
import { premiumService } from './PremiumService'
import { hideService } from './HideService'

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
   * Идемпотентность: platformTxId уникален — повторный вызов не дублирует начисление.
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

    // Записываем транзакцию с идемпотентностью через platformTxId
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      const { rowCount } = await client.query(
        `INSERT INTO surprise_shop_transactions
           (profile_id, tx_type, sku_id, platform_tx_id, amount, currency)
         VALUES ($1, 'buy_shards', $2, $3, $4, 'platform')
         ON CONFLICT (platform_tx_id) WHERE platform_tx_id IS NOT NULL DO NOTHING`,
        [profileId, skuId, platformTxId, pkg.shards],
      )

      // Дублирующая транзакция — возвращаем результат без повторного начисления
      if (rowCount === 0) {
        await client.query('ROLLBACK')
        return { shardsGranted: pkg.shards }
      }

      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }

    // Начисляем осколки через ShardWalletService
    await shardWalletService.addShards(
      profileId,
      pkg.shards,
      `shop:buy_shards:${skuId}`,
      `shop_shards_${platformTxId}`,
    )

    return { shardsGranted: pkg.shards }
  }

  // ---------------------------------------------------------------------------
  // Покупка товаров за осколки
  // ---------------------------------------------------------------------------

  /**
   * Купить товар за осколки (билеты, сброс перезарядки укрытия).
   * Идемпотентность через idempotencyKey.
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
   */
  private async buyTicketPackage(
    profileId: string,
    pkg: TicketPackage,
    idempotencyKey?: string,
  ): Promise<{ success: boolean }> {
    // Проверяем идемпотентность, если ключ передан
    if (idempotencyKey) {
      const duplicate = await this.checkIdempotency(idempotencyKey)
      if (duplicate) return { success: true }
    }

    // Списываем осколки
    const referenceId = idempotencyKey
      ? `shop_item_${idempotencyKey}`
      : undefined
    const spent = await shardWalletService.spendShards(
      profileId,
      pkg.priceShards,
      `shop:buy_tickets:${pkg.skuId}`,
      referenceId,
    )

    if (!spent) {
      throw new Error('Недостаточно осколков')
    }

    // Записываем транзакцию магазина
    await this.recordTransaction(
      profileId,
      'buy_item',
      pkg.skuId,
      pkg.priceShards,
      'shards',
      idempotencyKey,
    )

    // Начисляем билеты
    await ticketWalletService.addTickets(profileId, pkg.tickets)

    return { success: true }
  }

  /**
   * Купить сброс перезарядки укрытия за осколки.
   */
  private async buyHideReset(
    profileId: string,
    idempotencyKey?: string,
  ): Promise<{ success: boolean }> {
    // Проверяем идемпотентность, если ключ передан
    if (idempotencyKey) {
      const duplicate = await this.checkIdempotency(idempotencyKey)
      if (duplicate) return { success: true }
    }

    const price = SHOP_CATALOG.hideResetPriceShards

    // Списываем осколки
    const referenceId = idempotencyKey
      ? `shop_item_${idempotencyKey}`
      : undefined
    const spent = await shardWalletService.spendShards(
      profileId,
      price,
      'shop:buy_hide_reset',
      referenceId,
    )

    if (!spent) {
      throw new Error('Недостаточно осколков')
    }

    // Записываем транзакцию магазина
    await this.recordTransaction(
      profileId,
      'buy_item',
      'hide_reset',
      price,
      'shards',
      idempotencyKey,
    )

    // Сбрасываем перезарядку укрытия
    await hideService.resetCooldown(profileId)

    return { success: true }
  }

  // ---------------------------------------------------------------------------
  // Покупка VIP
  // ---------------------------------------------------------------------------

  /**
   * Купить VIP-подписку за платформенную валюту.
   * Идемпотентность через platformTxId.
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
    // Записываем транзакцию с идемпотентностью
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      const { rowCount } = await client.query(
        `INSERT INTO surprise_shop_transactions
           (profile_id, tx_type, sku_id, platform_tx_id, amount, currency)
         VALUES ($1, 'buy_vip', $2, $3, $4, 'platform')
         ON CONFLICT (platform_tx_id) WHERE platform_tx_id IS NOT NULL DO NOTHING`,
        [profileId, skuId, platformTxId, durationHours],
      )

      // Дублирующая транзакция — пропускаем
      if (rowCount === 0) {
        await client.query('ROLLBACK')
        return
      }

      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }

    // Выдаём VIP через PremiumService
    await premiumService.grantVip(profileId, durationHours)
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  /**
   * Проверить идемпотентность по idempotencyKey.
   * @returns true если операция уже была выполнена
   */
  private async checkIdempotency(idempotencyKey: string): Promise<boolean> {
    const { rows } = await this.pool.query(
      `SELECT id FROM surprise_shop_transactions
       WHERE idempotency_key = $1
       LIMIT 1`,
      [idempotencyKey],
    )
    return rows.length > 0
  }

  /**
   * Записать транзакцию магазина.
   */
  private async recordTransaction(
    profileId: string,
    txType: string,
    skuId: string,
    amount: number,
    currency: string,
    idempotencyKey?: string,
  ): Promise<void> {
    if (idempotencyKey) {
      await this.pool.query(
        `INSERT INTO surprise_shop_transactions
           (profile_id, tx_type, sku_id, amount, currency, idempotency_key)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`,
        [profileId, txType, skuId, amount, currency, idempotencyKey],
      )
    } else {
      await this.pool.query(
        `INSERT INTO surprise_shop_transactions
           (profile_id, tx_type, sku_id, amount, currency)
         VALUES ($1, $2, $3, $4, $5)`,
        [profileId, txType, skuId, amount, currency],
      )
    }
  }
}

export const shopService = new ShopService()
