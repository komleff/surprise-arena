import { Server, matchMaker, Room, Client as SClient } from 'colyseus'
import { WebSocketTransport } from '@colyseus/ws-transport'
import http from 'http'
import { Client } from 'colyseus.js'

class TestRoom extends Room {
  onCreate() { console.log('[TestRoom] onCreate') }
  onJoin(client: SClient) { console.log('[TestRoom] onJoin:', client.sessionId) }
}

const wsServer = http.createServer()
const gs = new Server({ transport: new WebSocketTransport({ server: wsServer }) })
gs.define('test', TestRoom)

wsServer.listen(2568, async () => {
  console.log('Listening on 2568')

  const room = await matchMaker.createRoom('test', {})
  console.log('Room created:', room.roomId)

  const client = new Client('ws://localhost:2568')
  try {
    const r = await client.joinById(room.roomId)
    console.log('CLIENT JOINED:', r.roomId)
    setTimeout(() => process.exit(0), 1000)
  } catch (e: any) {
    console.error('CLIENT FAIL:', e.message)
    process.exit(1)
  }
})
