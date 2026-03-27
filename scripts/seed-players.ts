// Заполнение тестовой БД фейковыми игроками
import { Pool } from 'pg'
import crypto from 'crypto'

const names = [
  'Шалтай', 'Болтай', 'Яйцеголов', 'Крепыш', 'Скорлупка',
  'Бамбук', 'Омлет', 'Глазунья', 'Пашот', 'Бенедикт',
  'Фаберже', 'Киндер', 'Варёный', 'Сырой', 'Всмятку',
  'Вкрутую', 'Хрупкий', 'Толстяк', 'Колобок', 'Снесла',
  'Курица', 'Страус', 'Перепёлка', 'Динозавр', 'Феникс',
  'Дракон', 'Грифон', 'Единорог', 'Цыплёнок', 'Петушок',
]

async function seed() {
  const pool = new Pool({
    connectionString:
      process.env.DATABASE_URL ||
      'postgresql://surprise_test:test_password@localhost:5433/surprise_arena_test',
  })

  const players: { name: string; weight: number; league: string }[] = []

  for (let i = 0; i < 30; i++) {
    const id = crypto.randomUUID()
    const weight = 100 + Math.floor(Math.random() * 900)
    const league = weight >= 500 ? 'surprise' : 'growth'
    const name = `${names[i]}_${Math.floor(Math.random() * 100)}`

    await pool.query(
      `INSERT INTO surprise_egg_profiles
        (id, platform_id, platform_type, display_name, weight, league)
       VALUES ($1, $2, 'standalone', $3, $4, $5)`,
      [id, `fake_${i}`, name, weight, league],
    )

    await pool.query(
      'INSERT INTO surprise_ticket_wallets (profile_id) VALUES ($1)',
      [id],
    )
    await pool.query(
      'INSERT INTO surprise_shard_wallets (profile_id) VALUES ($1)',
      [id],
    )

    players.push({ name, weight, league })
  }

  players.sort((a, b) => b.weight - a.weight)
  console.log('\n=== 30 фейковых игроков создано ===\n')
  console.log('Pos | Имя               | Масса | Лига')
  console.log('----|-------------------|-------|--------')
  players.forEach((p, i) => {
    const pos = String(i + 1).padStart(3)
    const nm = p.name.padEnd(17)
    const w = String(p.weight).padStart(5)
    console.log(`${pos} | ${nm} | ${w} | ${p.league}`)
  })

  await pool.end()
}

seed().catch(console.error)
