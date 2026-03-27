// Тест: воспроизводим dev-all.ts flow + hunt + WS join
import dotenv from 'dotenv'
import path from 'path'
dotenv.config({ path: path.resolve(__dirname, '../server/.env.local') })
process.env.DATABASE_URL = 'postgresql://surprise_test:test_password@localhost:5433/surprise_arena_test'

import { Server, matchMaker } from 'colyseus'
import { WebSocketTransport } from '@colyseus/ws-transport'
import http from 'http'
import { Client } from 'colyseus.js'

async function main() {
  const { DuelRoom } = await import('../server/src/rooms/DuelRoom')
  const { initializePostgres } = await import('../server/src/db/pool')

  initializePostgres()

  // Colyseus на 2568 (тестовый)
  const wsServer = http.createServer()
  const gs = new Server({ transport: new WebSocketTransport({ server: wsServer }) })
  gs.define('duel', DuelRoom)

  await new Promise<void>(r => wsServer.listen(2568, r))
  console.log('WS on 2568')

  // Проверяем matchMaker identity
  const { matchMaker: mm2 } = await import('colyseus')
  console.log('Same matchMaker?', matchMaker === mm2)

  // Проверяем matchMaker из DuelCoordinator
  const { duelCoordinator } = await import('../server/src/meta/services/DuelCoordinator')
  // DuelCoordinator использует matchMaker из colyseus
  // Если это тот же — room будет найден

  // Создаём room через matchMaker напрямую
  const room = await matchMaker.createRoom('duel', {
    duelId: '00000000-0000-4000-8000-000000000001',
    attackerId: '00000000-0000-4000-8000-000000000002',
    defenderId: null,
    attackerWeight: 200, defenderWeight: 150,
    attackerLeague: 'growth', defenderLeague: 'growth',
    isBotDefender: true, mode: 'hunt',
    config: { lossPct: 0.35, gainRatio: 0.9, fleeTaxPct: 0.05, minChance: 0.025, k: 1, actionShiftAA: 0, actionShiftAD: -0.3, baseFlee: 0.4, fleeWeightFactor: 0.3, minWeight: 100, surpriseExitThreshold: 300, attackerChoiceTimeout: 15, responseTimeout: 20 },
  })
  console.log('Room:', room.roomId)

  // Клиент подключается
  const client = new Client('ws://localhost:2568')
  try {
    const r = await client.joinById(room.roomId)
    console.log('JOINED:', r.roomId)
    r.onMessage('*', (type: any, msg: any) => console.log('MSG:', type, JSON.stringify(msg)))
    r.onLeave((code: any) => { console.log('LEFT:', code); process.exit(0) })

    // Отправляем attack
    setTimeout(() => {
      r.send('attacker_choice', { action: 'attack' })
      console.log('SENT attack')
    }, 1000)
  } catch (e: any) {
    console.error('FAIL:', e.message)
    process.exit(1)
  }

  setTimeout(() => process.exit(0), 20000)
}

main()
