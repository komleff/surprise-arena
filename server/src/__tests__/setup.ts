// ============================================================================
// Тестовая инфраструктура для E2E-тестов с реальной PostgreSQL
// Подготовка БД, миграции, очистка таблиц между тестами
// ============================================================================

import { Pool } from 'pg'
import fs from 'fs'
import path from 'path'
import { initializePostgres, closePostgres } from '../db/pool'

const TEST_DB_URL =
  process.env.DATABASE_URL ||
  'postgresql://surprise_test:test_password@localhost:5433/surprise_arena_test'

let pool: Pool | null = null

/**
 * Инициализировать тестовую БД: установить DATABASE_URL, создать пул,
 * выполнить миграции. Возвращает пул для прямых SQL-запросов в тестах.
 */
export async function setupTestDb(): Promise<Pool> {
  // Устанавливаем URL до инициализации пула, чтобы сервисы
  // через getPostgresPool() использовали тестовую БД
  process.env.DATABASE_URL = TEST_DB_URL

  // Инициализируем глобальный пул (используется сервисами)
  pool = initializePostgres()

  // Выполняем миграции напрямую (без таблицы _migrations — тесты всегда с нуля)
  const migrationSql = fs.readFileSync(
    path.join(__dirname, '../db/migrations/001_initial_schema.sql'),
    'utf-8',
  )
  await pool.query(migrationSql)

  return pool
}

/**
 * Очистить все таблицы между тестами (порядок зависимостей — дочерние первыми).
 * TRUNCATE CASCADE гарантирует корректную очистку FK-зависимостей.
 */
export async function cleanupTestDb(): Promise<void> {
  if (!pool) return

  await pool.query(`
    TRUNCATE TABLE surprise_raid_cooldowns CASCADE;
    TRUNCATE TABLE surprise_hourly_prizes CASCADE;
    TRUNCATE TABLE surprise_shop_transactions CASCADE;
    TRUNCATE TABLE surprise_collection CASCADE;
    TRUNCATE TABLE surprise_battle_log CASCADE;
    TRUNCATE TABLE surprise_duel_sessions CASCADE;
    TRUNCATE TABLE surprise_shard_transactions CASCADE;
    TRUNCATE TABLE surprise_shard_wallets CASCADE;
    TRUNCATE TABLE surprise_ticket_wallets CASCADE;
    TRUNCATE TABLE surprise_egg_profiles CASCADE;
  `)
}

/**
 * Закрыть пул после всех тестов.
 */
export async function teardownTestDb(): Promise<void> {
  await closePostgres()
  pool = null
}

/**
 * Получить тестовый пул для прямых SQL-запросов в тестах.
 */
export function getTestPool(): Pool {
  if (!pool) throw new Error('Тестовая БД не инициализирована — вызовите setupTestDb()')
  return pool
}
