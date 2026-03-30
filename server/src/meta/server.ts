// Серверная точка входа Surprise Arena (MetaServer)
// Адаптировано из slime-arena MetaServer

import dotenv from 'dotenv'
import path from 'path'
// .env.local в корне проекта — process.cwd() одинаков для dev (tsx) и production (PM2 cwd)
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') })

import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { initializePostgres, closePostgres } from '../db/pool'
import surpriseRoutes from './routes/surprise'
import authRoutes from './routes/auth'
import { hourlyPrizeService } from './services/HourlyPrizeService'

const app = express()
const port = Number(process.env.META_PORT || 3000)
const host = process.env.META_HOST || '0.0.0.0'

// Middleware
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true)
      // В dev-режиме разрешаем все origin (локальная сеть, localhost, IP)
      if (process.env.NODE_ENV !== 'production') {
        return callback(null, true)
      }
      // Production: разрешаем CORS_ORIGIN из env и localhost для внутренних запросов
      const allowed = process.env.CORS_ORIGIN
        ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim())
        : []
      if (allowed.includes(origin)) {
        return callback(null, true)
      }
      try {
        const url = new URL(origin)
        if (
          url.hostname === 'localhost' &&
          ['5173', '5174', '3000'].includes(url.port)
        ) {
          return callback(null, true)
        }
      } catch {
        // Невалидный URL
      }
      callback(new Error('CORS: origin not allowed'), false)
    },
    credentials: true,
  }),
)
app.use(express.json())
app.use(cookieParser())

// Логирование запросов
app.use((req, res, next) => {
  const start = Date.now()
  res.on('finish', () => {
    const duration = Date.now() - start
    console.log(
      `[MetaServer] ${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`,
    )
  })
  next()
})

// Проверка здоровья
app.get('/health', async (_req, res) => {
  let dbStatus = 'disconnected'
  try {
    const pool = initializePostgres()
    const result = await pool.query('SELECT 1')
    if (result.rowCount === 1) {
      dbStatus = 'connected'
    }
  } catch (err) {
    console.error('[Health] Ошибка проверки БД:', err)
  }

  const status = dbStatus === 'connected' ? 'ok' : 'error'
  res.status(status === 'ok' ? 200 : 503).json({
    status,
    database: dbStatus,
    timestamp: new Date().toISOString(),
    service: 'SurpriseArena-MetaServer',
  })
})

// API маршруты Surprise Arena (Architecture 5.1)
app.use('/api/v1/surprise', surpriseRoutes)
app.use('/api/v1/auth', authRoutes)

// Dev-эндпоинты — читы для тестирования (ENABLE_DEV_API=secret для production)
// В production доступ ограничен: заголовок X-Dev-Key должен совпадать с ENABLE_DEV_API
if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_DEV_API) {
  const { authMiddleware, AuthRequest } = require('./middleware/authMiddleware')
  const { ticketWalletService } = require('./services/TicketWalletService')
  const { shardWalletService } = require('./services/ShardWalletService')
  const { eggProfileService } = require('./services/EggProfileService')
  const { runtimeConfig: devRuntimeConfig } = require('../config/ConfigLoader')

  // В production — если ENABLE_DEV_API содержит секрет (не 'open'), проверяем заголовок X-Dev-Key
  // Значение 'open' = доступ без ограничений (для внутреннего тестирования)
  const devKeyGuard = (req: any, res: any, next: any) => {
    const devApiValue = process.env.ENABLE_DEV_API
    if (process.env.NODE_ENV === 'production' && devApiValue && devApiValue !== 'open') {
      const key = req.headers['x-dev-key']
      if (key !== devApiValue) {
        return res.status(403).json({ error: 'forbidden', message: 'Invalid dev key' })
      }
    }
    next()
  }
  app.use('/api/v1/dev', devKeyGuard)

  app.post('/api/v1/dev/give-tickets', authMiddleware, async (req: any, res: any) => {
    const profileId = (req as any).profileId
    const count = req.body.count || 10
    const result = await ticketWalletService.addTickets(profileId, count)
    res.json({ tickets: result })
  })

  app.post('/api/v1/dev/give-shards', authMiddleware, async (req: any, res: any) => {
    const profileId = (req as any).profileId
    const count = req.body.count || 100
    const result = await shardWalletService.addShards(profileId, count, 'dev_cheat')
    res.json({ shards: result })
  })

  app.post('/api/v1/dev/clear-lock', authMiddleware, async (req: any, res: any) => {
    const profileId = (req as any).profileId
    const { DuelCoordinator } = require('./services/DuelCoordinator')
    DuelCoordinator.clearActiveDuel(profileId)
    res.json({ cleared: true })
  })

  app.post('/api/v1/dev/set-weight', authMiddleware, async (req: any, res: any) => {
    const profileId = (req as any).profileId
    const weight = req.body.weight || 500
    await eggProfileService.updateWeight(profileId, weight, {
      surpriseEnterThreshold: devRuntimeConfig.leagues.surpriseEnterThreshold,
      surpriseExitThreshold: devRuntimeConfig.leagues.surpriseExitThreshold,
      minWeight: devRuntimeConfig.leagues.minWeight,
    })
    res.json({ weight })
  })

  // Выдать VIP/Premium статус игроку (для ручного тестирования)
  app.post('/api/v1/dev/grant-vip', authMiddleware, async (req: any, res: any) => {
    const profileId = req.profileId
    const hours = req.body.hours || 24
    const { getPostgresPool } = require('../db/pool')
    const pool = getPostgresPool()
    await pool.query(
      `UPDATE surprise_egg_profiles SET vip_until = NOW() + INTERVAL '1 hour' * $2, updated_at = NOW() WHERE id = $1`,
      [profileId, hours],
    )
    res.json({ vip: true, hours })
  })

  app.post('/api/v1/dev/grant-premium', authMiddleware, async (req: any, res: any) => {
    const profileId = req.profileId
    const hours = req.body.hours || 24
    const { getPostgresPool } = require('../db/pool')
    const pool = getPostgresPool()
    await pool.query(
      `UPDATE surprise_egg_profiles SET premium_until = NOW() + INTERVAL '1 hour' * $2, updated_at = NOW() WHERE id = $1`,
      [profileId, hours],
    )
    res.json({ premium: true, hours })
  })

  // Засеять рейтинг ботами с равномерным распределением массы
  app.post('/api/v1/dev/seed-leaderboard', authMiddleware, async (req: any, res: any) => {
    const { getPostgresPool } = require('../db/pool')
    const pool = getPostgresPool()
    const minW = req.body.minWeight || 120
    const maxW = req.body.maxWeight || 1000
    const count = req.body.count || 50
    const threshold = devRuntimeConfig.leagues.surpriseEnterThreshold

    // Русские имена для ботов
    const names = [
      'Курица', 'Пингвин', 'Страус', 'Фламинго', 'Попугай',
      'Ворона', 'Синица', 'Сокол', 'Орёл', 'Колибри',
      'Пеликан', 'Цапля', 'Журавль', 'Утка', 'Гусь',
      'Индюк', 'Павлин', 'Снегирь', 'Дятел', 'Сова',
    ]

    const created = []
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      for (let i = 0; i < count; i++) {
        const weight = Math.round(minW + (maxW - minW) * (i / (count - 1)))
        const league = weight >= threshold ? 'surprise' : 'growth'
        const name = `${names[i % names.length]}_${100 + i}`
        const platformId = `seed_bot_${Date.now()}_${i}`

        const { rows } = await client.query(
          `INSERT INTO surprise_egg_profiles
             (platform_id, platform_type, display_name, weight, league, last_active_at)
           VALUES ($1, 'bot', $2, $3, $4, NOW())
           RETURNING id`,
          [platformId, name, weight, league],
        )
        const profileId = rows[0].id

        // Кошельки
        await client.query('INSERT INTO surprise_ticket_wallets (profile_id) VALUES ($1)', [profileId])
        await client.query('INSERT INTO surprise_shard_wallets (profile_id) VALUES ($1)', [profileId])

        created.push({ name, weight, league })
      }
      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }

    res.json({ seeded: created.length, range: `${minW}–${maxW}`, players: created })
  })
}

// 404
app.use((_req, res) => {
  res.status(404).json({
    error: 'not_found',
    message: 'Endpoint not found',
  })
})

// Обработка ошибок
app.use(
  (
    err: Error & { status?: number },
    req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    // Ошибка парсинга JSON
    if (err instanceof SyntaxError && err.status === 400) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Invalid JSON body',
      })
    }

    console.error('[MetaServer] Ошибка:', err)
    res.status(500).json({
      error: 'internal_error',
      message:
        process.env.NODE_ENV === 'development'
          ? err.message
          : 'Internal server error',
    })
  },
)

async function start() {
  try {
    console.log('[MetaServer] Запуск...')
    initializePostgres()

    // Запускаем ежечасное распределение призов (FR-15)
    hourlyPrizeService.start()

    app.listen(port, host, () => {
      console.log(`[MetaServer] Слушает http://${host}:${port}`)
      console.log(
        `[MetaServer] Среда: ${process.env.NODE_ENV || 'development'}`,
      )
    })

    // Запускаем Colyseus в том же процессе (общий in-memory кэш для DuelCoordinator)
    // Отдельный MatchServer-процесс требует Redis — пока не реализован (Architecture 4.2)
    {
      try {
        const http = require('http')
        const { Server } = require('colyseus')
        const { WebSocketTransport } = require('@colyseus/ws-transport')
        const { DuelRoom } = require('../rooms/DuelRoom')
        const matchPort = Number(process.env.MATCH_PORT || 2567)
        const httpServer = http.createServer()
        const gameServer = new Server({
          transport: new WebSocketTransport({ server: httpServer }),
          gracefullyShutdown: false,
        })
        gameServer.define('duel', DuelRoom)
        gameServer.listen(matchPort).then(() => {
          console.log(`[MatchServer] Слушает ws://0.0.0.0:${matchPort} (dev, общий кэш)`)
        })
      } catch (err) {
        console.error('[MatchServer] Не удалось запустить Colyseus:', err)
      }
    }
  } catch (error) {
    console.error('[MetaServer] Ошибка запуска:', error)
    process.exit(1)
  }
}

async function shutdown() {
  console.log('[MetaServer] Остановка...')
  try {
    hourlyPrizeService.stop()
    await closePostgres()
    console.log('[MetaServer] Остановлен')
    process.exit(0)
  } catch (error) {
    console.error('[MetaServer] Ошибка при остановке:', error)
    process.exit(1)
  }
}

process.on('uncaughtException', (error: Error) => {
  console.error('[MetaServer] FATAL: Необработанное исключение:', error)
  setTimeout(() => process.exit(1), 1000)
})

process.on('unhandledRejection', (reason: unknown) => {
  console.error('[MetaServer] FATAL: Необработанный rejection:', reason)
  setTimeout(() => process.exit(1), 1000)
})

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

if (require.main === module) {
  start()
}

export { app, start }
