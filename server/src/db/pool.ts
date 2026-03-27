import { Pool } from 'pg'

// Пул соединений PostgreSQL — единственная точка подключения к БД.
// Redis не используется — весь кэш in-memory (Architecture 4.2).
let pgPool: Pool | null = null

export function initializePostgres(): Pool {
  if (pgPool) {
    return pgPool
  }

  const databaseUrl =
    process.env.DATABASE_URL ||
    'postgresql://surprise:surprise_dev@localhost:5432/surprise_arena'

  pgPool = new Pool({
    connectionString: databaseUrl,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  })

  pgPool.on('error', (err: Error) => {
    console.error('[DB] Ошибка idle-клиента PostgreSQL', err)
  })

  console.log('[DB] Пул PostgreSQL инициализирован')
  return pgPool
}

export function getPostgresPool(): Pool {
  if (!pgPool) {
    throw new Error(
      'Пул PostgreSQL не инициализирован. Вызовите initializePostgres().',
    )
  }
  return pgPool
}

export async function closePostgres(): Promise<void> {
  if (pgPool) {
    await pgPool.end()
    pgPool = null
    console.log('[DB] Пул PostgreSQL закрыт')
  }
}
