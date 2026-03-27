// Запуск MetaServer (Express :3000) + Colyseus (:2567) в одном процессе
// matchMaker общий — room создаётся через matchMaker.createRoom, клиент через joinById
import dotenv from 'dotenv'
import path from 'path'
dotenv.config({ path: path.resolve(__dirname, '../server/.env.local') })

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    'postgresql://surprise_test:test_password@localhost:5433/surprise_arena_test'
}

async function main() {
  const { Server } = await import('colyseus')
  const { WebSocketTransport } = await import('@colyseus/ws-transport')
  const http = await import('http')
  const { DuelRoom } = await import('../server/src/rooms/DuelRoom')
  const { initializePostgres } = await import('../server/src/db/pool')

  initializePostgres()

  // 1. Colyseus на порту 2567 (отдельный HTTP сервер)
  const wsServer = http.createServer()
  const gameServer = new Server({
    transport: new WebSocketTransport({ server: wsServer }),
  })
  gameServer.define('duel', DuelRoom)

  const matchPort = Number(process.env.MATCH_PORT || 2567)
  await new Promise<void>((resolve) => {
    wsServer.listen(matchPort, () => {
      console.log(`[MatchServer] WS на ws://0.0.0.0:${matchPort}`)
      resolve()
    })
  })

  // 2. MetaServer (Express) на порту 3000 — import запустит start()
  // НО start() вызывается только если require.main === module
  // Поэтому вызываем start() явно
  const { start } = await import('../server/src/meta/server')
  await start()

  console.log('[dev-all] Оба сервера запущены. Ctrl+C для остановки.')
}

main().catch((err) => {
  console.error('[dev-all] Ошибка:', err)
  process.exit(1)
})
