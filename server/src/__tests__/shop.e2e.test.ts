// ============================================================================
// E2E-тесты ShopService — покупка осколков и товаров с реальной PostgreSQL
// Архитектура 3.7–3.8, идемпотентность через platform_tx_id
// ============================================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { Pool } from 'pg'
import { ShopService } from '../meta/services/ShopService'
import { setupTestDb, cleanupTestDb, teardownTestDb, getTestPool } from './setup'

// ---------------------------------------------------------------------------
// Пропускаем E2E-тесты, если нет подключения к тестовой БД
// ---------------------------------------------------------------------------
const SKIP = !process.env.DATABASE_URL
const describeE2E = SKIP ? describe.skip : describe

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

/** Создать профиль с кошельками напрямую через SQL */
async function createTestProfile(
  pool: Pool,
  overrides: {
    shardBalance?: number
    platformId?: string
  } = {},
): Promise<string> {
  const platformId = overrides.platformId ?? `shop_test_${Date.now()}_${Math.random().toString(36).slice(2)}`
  const shardBalance = overrides.shardBalance ?? 0

  const { rows } = await pool.query(
    `INSERT INTO surprise_egg_profiles
       (platform_id, platform_type, display_name)
     VALUES ($1, 'test', 'Shop Test Player')
     RETURNING id`,
    [platformId],
  )

  const profileId = rows[0].id as string

  // Создаём кошелёк билетов
  await pool.query(
    'INSERT INTO surprise_ticket_wallets (profile_id) VALUES ($1)',
    [profileId],
  )

  // Создаём кошелёк осколков с начальным балансом
  await pool.query(
    'INSERT INTO surprise_shard_wallets (profile_id, balance, total_earned) VALUES ($1, $2, $3)',
    [profileId, shardBalance, shardBalance],
  )

  return profileId
}

// ---------------------------------------------------------------------------
// Тесты
// ---------------------------------------------------------------------------

describeE2E('ShopService — E2E', () => {
  let pool: Pool
  let shop: ShopService

  beforeAll(async () => {
    pool = await setupTestDb()
    shop = new ShopService()
  })

  afterAll(async () => {
    await teardownTestDb()
  })

  beforeEach(async () => {
    await cleanupTestDb()
  })

  // -------------------------------------------------------------------------
  // Тест 1: Идемпотентность buyShards — повторная покупка не дублирует осколки
  // -------------------------------------------------------------------------
  it('buyShards идемпотентность: повторный вызов с тем же platformTxId не добавляет осколки дважды', async () => {
    // Arrange
    const profileId = await createTestProfile(pool, { shardBalance: 0 })
    const platformTxId = `tx_test_${Date.now()}`
    const skuId = 'shards_s' // 30 осколков

    // Act: первая покупка
    const result1 = await shop.buyShards(profileId, skuId, platformTxId)
    expect(result1.shardsGranted).toBe(30)

    // Act: повторная покупка с тем же platformTxId
    const result2 = await shop.buyShards(profileId, skuId, platformTxId)
    expect(result2.shardsGranted).toBe(30) // Возвращает кэшированный результат

    // Assert: баланс осколков — ровно 30, не 60
    const { rows: wallet } = await pool.query(
      'SELECT balance, total_earned FROM surprise_shard_wallets WHERE profile_id = $1',
      [profileId],
    )
    expect(wallet[0].balance).toBe(30)

    // Assert: одна транзакция в surprise_shop_transactions
    const { rows: transactions } = await pool.query(
      'SELECT * FROM surprise_shop_transactions WHERE profile_id = $1',
      [profileId],
    )
    expect(transactions).toHaveLength(1)
    expect(transactions[0].platform_tx_id).toBe(platformTxId)
    expect(transactions[0].shards_granted).toBe(30)

    // Assert: одна запись в surprise_shard_transactions
    const { rows: shardTx } = await pool.query(
      'SELECT * FROM surprise_shard_transactions WHERE profile_id = $1',
      [profileId],
    )
    expect(shardTx).toHaveLength(1)
  })

  // -------------------------------------------------------------------------
  // Тест 2: buyItem с недостаточным балансом → ошибка
  // -------------------------------------------------------------------------
  it('buyItem: при недостаточном балансе осколков выбрасывает ошибку', async () => {
    // Arrange: профиль с 0 осколков
    const profileId = await createTestProfile(pool, { shardBalance: 0 })

    // Act & Assert: покупка билетов за осколки при нулевом балансе
    await expect(
      shop.buyItem(profileId, 'ticket_1'),
    ).rejects.toThrow('Недостаточно осколков')

    // Assert: баланс не изменился
    const { rows: wallet } = await pool.query(
      'SELECT balance FROM surprise_shard_wallets WHERE profile_id = $1',
      [profileId],
    )
    expect(wallet[0].balance).toBe(0)

    // Assert: нет записей в surprise_shop_transactions
    const { rows: transactions } = await pool.query(
      'SELECT * FROM surprise_shop_transactions WHERE profile_id = $1',
      [profileId],
    )
    expect(transactions).toHaveLength(0)
  })

  // -------------------------------------------------------------------------
  // Тест 3: buyItem happy path — покупка билетов за осколки
  // -------------------------------------------------------------------------
  it('buyItem happy path: покупка ticket_1 списывает 8 осколков и добавляет 1 билет', async () => {
    // Arrange: профиль со 100 осколками
    const profileId = await createTestProfile(pool, { shardBalance: 100 })

    // Act: покупаем ticket_1 (1 билет за 8 осколков)
    const result = await shop.buyItem(profileId, 'ticket_1')
    expect(result.success).toBe(true)

    // Assert: осколки списались (100 - 8 = 92)
    const { rows: wallet } = await pool.query(
      'SELECT balance FROM surprise_shard_wallets WHERE profile_id = $1',
      [profileId],
    )
    expect(wallet[0].balance).toBe(92)

    // Assert: билеты увеличились (начальное значение 5 + 1 = 6, DEFAULT в миграции)
    const { rows: tickets } = await pool.query(
      'SELECT count FROM surprise_ticket_wallets WHERE profile_id = $1',
      [profileId],
    )
    expect(tickets[0].count).toBe(6)

    // Assert: одна транзакция в surprise_shop_transactions
    const { rows: transactions } = await pool.query(
      'SELECT * FROM surprise_shop_transactions WHERE profile_id = $1',
      [profileId],
    )
    expect(transactions).toHaveLength(1)
    expect(transactions[0].sku_id).toBe('ticket_1')
    expect(transactions[0].tickets_granted).toBe(1)
  })

  // -------------------------------------------------------------------------
  // Тест 4: buyVip — покупка VIP-подписки
  // -------------------------------------------------------------------------
  it('buyVip: устанавливает vip_until на профиле', async () => {
    // Arrange: профиль без VIP
    const profileId = await createTestProfile(pool)
    const platformTxId = `vip_test_${Date.now()}`

    // Запоминаем время ДО покупки
    const beforeBuy = new Date()

    // Act: покупаем VIP на 24 часа
    await shop.buyVip(profileId, 'vip_24h', platformTxId, 24)

    // Assert: vip_until установлен и находится в будущем (примерно +24 часа от NOW())
    const { rows: profile } = await pool.query(
      'SELECT vip_until FROM surprise_egg_profiles WHERE id = $1',
      [profileId],
    )
    expect(profile[0].vip_until).not.toBeNull()

    const vipUntil = new Date(profile[0].vip_until as string)
    // vip_until должен быть примерно через 24 часа (±1 минута на выполнение теста)
    const expectedMin = new Date(beforeBuy.getTime() + 23 * 60 * 60 * 1000)
    const expectedMax = new Date(beforeBuy.getTime() + 25 * 60 * 60 * 1000)
    expect(vipUntil.getTime()).toBeGreaterThan(expectedMin.getTime())
    expect(vipUntil.getTime()).toBeLessThan(expectedMax.getTime())

    // Assert: одна транзакция в surprise_shop_transactions
    const { rows: transactions } = await pool.query(
      'SELECT * FROM surprise_shop_transactions WHERE profile_id = $1',
      [profileId],
    )
    expect(transactions).toHaveLength(1)
    expect(transactions[0].platform_tx_id).toBe(platformTxId)
    expect(transactions[0].sku_id).toBe('vip_24h')
  })
})
