import dotenv from 'dotenv'
import fs from 'fs'
import path from 'path'
// Загружаем .env.local из корня проекта (для автономного запуска node migrate.js)
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') })
import { initializePostgres, closePostgres } from './pool'

// Простой скрипт миграций: выполняет SQL-файлы из migrations/ по порядку.
// Отслеживает выполненные миграции в таблице _migrations.

async function runMigrations(): Promise<void> {
  const pool = initializePostgres()

  // Создаём таблицу для отслеживания миграций
  await pool.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      name VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  const migrationsDir = path.join(__dirname, 'migrations')
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()

  const { rows: applied } = await pool.query('SELECT name FROM _migrations')
  const appliedSet = new Set(applied.map((r: { name: string }) => r.name))

  for (const file of files) {
    if (appliedSet.has(file)) {
      console.log(`[Migrate] Пропуск: ${file} (уже применена)`)
      continue
    }

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8')
    console.log(`[Migrate] Применяю: ${file}`)

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(sql)
      await client.query('INSERT INTO _migrations (name) VALUES ($1)', [file])
      await client.query('COMMIT')
      console.log(`[Migrate] Готово: ${file}`)
    } catch (err) {
      await client.query('ROLLBACK')
      console.error(`[Migrate] Ошибка в ${file}:`, err)
      throw err
    } finally {
      client.release()
    }
  }

  console.log('[Migrate] Все миграции применены')
  await closePostgres()
}

runMigrations().catch((err) => {
  console.error('[Migrate] Критическая ошибка:', err)
  process.exit(1)
})
