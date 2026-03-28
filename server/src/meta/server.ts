// Серверная точка входа Surprise Arena (MetaServer)
// Адаптировано из slime-arena MetaServer

import dotenv from 'dotenv'
import path from 'path'
dotenv.config({ path: path.resolve(__dirname, '../../.env.local') })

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
      // Production: разрешаем только localhost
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

// Dev-эндпоинты (только не-production) — читы для тестирования
if (process.env.NODE_ENV !== 'production') {
  const { authMiddleware, AuthRequest } = require('./middleware/authMiddleware')
  const { ticketWalletService } = require('./services/TicketWalletService')
  const { shardWalletService } = require('./services/ShardWalletService')
  const { eggProfileService } = require('./services/EggProfileService')
  const { runtimeConfig: devRuntimeConfig } = require('../config/ConfigLoader')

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

    // В dev-режиме запускаем Colyseus в том же процессе (общий кэш)
    if (process.env.NODE_ENV !== 'production') {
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
