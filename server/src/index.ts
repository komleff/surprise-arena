// ============================================================================
// MatchServer — точка входа Colyseus (Architecture 2.2)
// Отдельный процесс от MetaServer (Express REST API).
// Обслуживает WebSocket-комнаты боя через DuelRoom.
// ============================================================================

import dotenv from 'dotenv'
import path from 'path'
// .env.local в корне проекта — process.cwd() одинаков для dev (tsx) и production (PM2 cwd)
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') })

import http from 'http'
import { Server } from 'colyseus'
import { WebSocketTransport } from '@colyseus/ws-transport'
import { DuelRoom } from './rooms/DuelRoom'
import { hourlyPrizeService } from './meta/services/HourlyPrizeService'

const MATCH_PORT = Number(process.env.MATCH_PORT || 2567)
const MATCH_HOST = process.env.MATCH_HOST || '0.0.0.0'

async function start(): Promise<void> {
  // HTTP-сервер для WebSocket-транспорта
  const httpServer = http.createServer()

  const gameServer = new Server({
    transport: new WebSocketTransport({ server: httpServer }),
    gracefullyShutdown: false, // управляем вручную
  })

  // Регистрируем комнату боя (Architecture 6.1)
  gameServer.define('duel', DuelRoom)

  // Запускаем ежечасное распределение призов (единственный setInterval-job, FR-15)
  hourlyPrizeService.start()

  // Обработчик корректного завершения
  gameServer.onShutdown(() => {
    console.log('[MatchServer] Остановка...')
    hourlyPrizeService.stop()
  })

  await gameServer.listen(MATCH_PORT, MATCH_HOST)
  console.log(`[MatchServer] Слушает ws://${MATCH_HOST}:${MATCH_PORT}`)
  console.log(
    `[MatchServer] Среда: ${process.env.NODE_ENV || 'development'}`,
  )
}

// ---------------------------------------------------------------------------
// Корректное завершение по сигналам
// ---------------------------------------------------------------------------

process.on('uncaughtException', (error: Error) => {
  console.error('[MatchServer] FATAL: Необработанное исключение:', error)
  setTimeout(() => process.exit(1), 1000)
})

process.on('unhandledRejection', (reason: unknown) => {
  console.error('[MatchServer] FATAL: Необработанный rejection:', reason)
  setTimeout(() => process.exit(1), 1000)
})

process.on('SIGINT', () => process.exit(0))
process.on('SIGTERM', () => process.exit(0))

start().catch((error) => {
  console.error('[MatchServer] Ошибка запуска:', error)
  process.exit(1)
})
