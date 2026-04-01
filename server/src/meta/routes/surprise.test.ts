import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import http from 'node:http'
import express, { Request, Response, NextFunction } from 'express'
import type { EggProfile } from '../services/EggProfileService'
import { League } from '@surprise-arena/shared'

// Мокируем authMiddleware
vi.mock('../middleware/authMiddleware', () => ({
  authMiddleware: (req: any, _res: Response, next: NextFunction) => {
    req.profileId = req.headers['x-test-profile'] || 'test-player'
    next()
  },
}))

// Мокируем сервисы
vi.mock('../services/EggProfileService', () => ({
  eggProfileService: {
    getById: vi.fn(),
    isHidden: vi.fn().mockReturnValue(false),
    isShielded: vi.fn().mockReturnValue(false),
    isComebackActive: vi.fn().mockReturnValue(false),
    isPremium: vi.fn().mockReturnValue(false),
    isVip: vi.fn().mockReturnValue(false),
    removeShield: vi.fn().mockResolvedValue(undefined),
  },
}))

vi.mock('../services/TicketWalletService', () => ({
  ticketWalletService: {
    getTickets: vi.fn().mockResolvedValue({ count: 10, maxTickets: 10, nextRegenAt: null }),
    deduct: vi.fn().mockResolvedValue(true),
    refund: vi.fn().mockResolvedValue(undefined),
  },
}))

vi.mock('../services/HuntMatchmaker', () => ({
  huntMatchmaker: {
    registerOnline: vi.fn(),
    findTarget: vi.fn().mockResolvedValue({ target: null, isBot: false, fromOnlinePool: false }),
    unregisterOnline: vi.fn(),
  },
}))

vi.mock('../services/DuelCoordinator', () => ({
  duelCoordinator: {
    startHunt: vi.fn().mockResolvedValue({ duelId: 'duel-123', attackerJoinToken: 'token-a' }),
    startRaid: vi.fn().mockResolvedValue({ duelId: 'duel-456', attackerJoinToken: 'token-r' }),
    startRevenge: vi.fn().mockResolvedValue({ duelId: 'duel-789', attackerJoinToken: 'token-rev' }),
  },
}))

vi.mock('../services/HideService', () => ({
  hideService: { stopHide: vi.fn().mockResolvedValue(undefined) },
}))

vi.mock('../services/RaidService', () => ({
  raidService: {
    validateRaid: vi.fn().mockReturnValue({ valid: true }),
    getRaidCost: vi.fn().mockReturnValue(1),
    checkCooldown: vi.fn().mockResolvedValue(false),
    recordRaid: vi.fn().mockResolvedValue(undefined),
  },
}))

vi.mock('../services/LeaderboardService', () => ({
  leaderboardService: { getPosition: vi.fn().mockResolvedValue(1) },
}))

vi.mock('../services/BattleLogService', () => ({
  battleLogService: { canRevenge: vi.fn() },
}))

vi.mock('../../config/ConfigLoader', () => ({
  runtimeConfig: {
    economy: { huntCost: 1 },
    battle: { lossPct: 0.35, gainRatio: 0.9, fleeTaxPct: 0.05, minChance: 0.025, k: 1, actionShiftAA: 0, actionShiftAD: -0.3, baseFlee: 0.4, fleeWeightFactor: 0.3, attackerChoiceTimeout: 15, responseTimeout: 20 },
    leagues: { minWeight: 100, surpriseExitThreshold: 300 },
    premium: { premiumGainBonus: 0.5, vipGainBonus: 1.0 },
    comeback: { comebackInSurpriseLeague: true },
    raid: { minRaidWeight: 300 },
  },
}))

// Импорт после моков
import surpriseRouter from './surprise'
import { eggProfileService } from '../services/EggProfileService'

// Тестовый профиль в укрытии
const hiddenProfile: EggProfile = {
  id: 'attacker-hidden',
  platformId: 'p1',
  platformType: 'test',
  displayName: 'Hidden Player',
  avatarUrl: null,
  weight: 500,
  league: League.Surprise,
  hideUntil: new Date(Date.now() + 60000),
  hideCooldownUntil: null,
  shieldUntil: null,
  comebackMultiplier: null,
  comebackWinsLeft: null,
  comebackUntil: null,
  guestId: null,
  premiumUntil: null,
  vipUntil: null,
  rewardedClaimsToday: 0,
  rewardedResetDate: '2026-04-01',
  lastActiveAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
}

function makeRequest(
  server: http.Server,
  method: string,
  path: string,
  body: Record<string, any> = {},
  profileId = 'test-player',
): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const addr = server.address() as { port: number }
    const payload = JSON.stringify(body)
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          'X-Test-Profile': profileId,
        },
      },
      (res) => {
        let data = ''
        res.on('data', (chunk) => { data += chunk })
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode || 0, body: JSON.parse(data) })
          } catch {
            resolve({ status: res.statusCode || 0, body: {} })
          }
        })
      },
    )
    req.on('error', reject)
    req.write(payload)
    req.end()
  })
}

let server: http.Server

beforeAll(() => {
  const app = express()
  app.use(express.json())
  app.use('/', surpriseRouter)
  server = app.listen(0)
})

afterAll(() => {
  server.close()
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(eggProfileService.isHidden).mockReturnValue(false)
})

describe('POST /hunt/start — проверка укрытия атакующего', () => {
  it('возвращает 400 attacker_hidden если атакующий в укрытии', async () => {
    vi.mocked(eggProfileService.getById).mockResolvedValue(hiddenProfile)
    vi.mocked(eggProfileService.isHidden).mockReturnValue(true)

    const result = await makeRequest(server, 'POST', '/hunt/start')

    expect(result.status).toBe(400)
    expect(result.body.error).toBe('attacker_hidden')
  })
})

describe('POST /raid/start — проверка укрытия атакующего', () => {
  it('возвращает 400 attacker_hidden если атакующий в укрытии', async () => {
    vi.mocked(eggProfileService.getById).mockResolvedValueOnce(hiddenProfile)
    vi.mocked(eggProfileService.isHidden).mockReturnValue(true)

    const result = await makeRequest(server, 'POST', '/raid/start', { targetPlayerId: 'target-1' })

    expect(result.status).toBe(400)
    expect(result.body.error).toBe('attacker_hidden')
    // Убеждаемся, что второй getById не вызван (fail-fast до проверки цели)
    expect(vi.mocked(eggProfileService.getById)).toHaveBeenCalledTimes(1)
  })
})

describe('POST /revenge/start — проверка укрытия атакующего', () => {
  it('возвращает 400 attacker_hidden если атакующий в укрытии', async () => {
    vi.mocked(eggProfileService.getById).mockResolvedValue(hiddenProfile)
    vi.mocked(eggProfileService.isHidden).mockReturnValue(true)

    const result = await makeRequest(server, 'POST', '/revenge/start', { logEntryId: 'log-1' })

    expect(result.status).toBe(400)
    expect(result.body.error).toBe('attacker_hidden')
  })
})
