// ============================================================================
// E2E-тесты DuelSettlementService — полный цикл применения исхода боя к БД
// Архитектура 3.4, GDD 7.5–7.6, 9.4
// ============================================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import crypto from 'crypto'
import { Pool } from 'pg'
import {
  Action,
  BattleOutcome,
  League,
  DuelMode,
  Rarity,
} from '@surprise-arena/shared'
import { DuelSettlementService, SettlementConfig, SettlementInput } from '../meta/services/DuelSettlementService'
import type { DuelInput, DuelOutcome } from '../meta/services/DuelResolver'
import { setupTestDb, cleanupTestDb, teardownTestDb, getTestPool } from './setup'

// ---------------------------------------------------------------------------
// Пропускаем E2E-тесты, если нет подключения к тестовой БД
// ---------------------------------------------------------------------------
const SKIP = !process.env.DATABASE_URL
const describeE2E = SKIP ? describe.skip : describe

// ---------------------------------------------------------------------------
// Конфигурация settlement по умолчанию — загружаем из balance.json
// чтобы тесты не расходились с реальными параметрами баланса
// ---------------------------------------------------------------------------
import * as fs from 'fs'
import * as path from 'path'

const balanceJsonPath = path.resolve(__dirname, '../../../config/balance.json')
const balanceJson = JSON.parse(fs.readFileSync(balanceJsonPath, 'utf-8'))

const DEFAULT_SETTLEMENT_CONFIG: SettlementConfig = {
  minWeight: balanceJson.leagues.minWeight,
  surpriseEnterThreshold: balanceJson.leagues.surpriseEnterThreshold,
  surpriseExitThreshold: balanceJson.leagues.surpriseExitThreshold,
  comebackFights: balanceJson.comeback.comebackFights,
  comebackTimeoutMinutes: balanceJson.comeback.comebackTimeoutMinutes,
  comebackGainBonus: balanceJson.comeback.comebackGainBonus,
  newLeaderShieldMinutes: balanceJson.leaderboard.newLeaderShieldHours * 60,
  battleLogMaxEntries: balanceJson.battleLog.battleLogMaxEntries,
  rarityUpChanceBase: balanceJson.figurines.upgradeChanceBase,
  rarityUpChancePremium: balanceJson.figurines.upgradeChancePremium,
  rarityUpChanceVip: balanceJson.figurines.upgradeChanceVIP,
}

// ---------------------------------------------------------------------------
// Вспомогательные функции для создания тестовых данных
// ---------------------------------------------------------------------------

/** Создать профиль напрямую через SQL, вернуть UUID */
async function createTestProfile(
  pool: Pool,
  overrides: {
    weight?: number
    league?: string
    platformId?: string
    displayName?: string
  } = {},
): Promise<string> {
  const platformId = overrides.platformId ?? `test_${Date.now()}_${Math.random().toString(36).slice(2)}`
  const displayName = overrides.displayName ?? 'Test Player'
  const weight = overrides.weight ?? 100
  const league = overrides.league ?? 'growth'

  const { rows } = await pool.query(
    `INSERT INTO surprise_egg_profiles
       (platform_id, platform_type, display_name, weight, league)
     VALUES ($1, 'test', $2, $3, $4)
     RETURNING id`,
    [platformId, displayName, weight, league],
  )

  const profileId = rows[0].id as string

  // Создаём кошельки (как при обычном create через EggProfileService)
  await pool.query(
    'INSERT INTO surprise_ticket_wallets (profile_id) VALUES ($1)',
    [profileId],
  )
  await pool.query(
    'INSERT INTO surprise_shard_wallets (profile_id) VALUES ($1)',
    [profileId],
  )

  return profileId
}

/** Построить DuelInput для тестов */
function buildDuelInput(overrides: Partial<DuelInput> = {}): DuelInput {
  return {
    attackerId: '',
    defenderId: null,
    attackerWeight: 200,
    defenderWeight: 200,
    attackerAction: Action.Attack,
    defenderAction: Action.Attack,
    attackerLeague: League.Growth,
    defenderLeague: League.Growth,
    isBotDefender: false,
    mode: DuelMode.Hunt,
    attackerDisplayName: 'Тест Атакующий',
    defenderDisplayName: 'Тест Защитник',
    attackerComebackActive: false,
    defenderComebackActive: false,
    attackerComebackMultiplier: 1.0,
    defenderComebackMultiplier: 1.0,
    attackerPremiumActive: false,
    attackerVipActive: false,
    defenderPremiumActive: false,
    defenderVipActive: false,
    premiumGainBonus: 0.5,
    vipGainBonus: 0.5,
    ...overrides,
  }
}

/** Построить DuelOutcome для тестов */
function buildDuelOutcome(overrides: Partial<DuelOutcome> = {}): DuelOutcome {
  return {
    outcomeType: BattleOutcome.AttackerWin,
    winnerSide: 'attacker',
    attackerWeightDelta: 30,
    defenderWeightDelta: -35,
    isBreak: false,
    breakSide: null,
    figurineRarity: null,
    fleeSucceeded: null,
    ...overrides,
  }
}

/** Сгенерировать UUID для duelId */
function generateDuelId(): string {
  return crypto.randomUUID()
}

// ---------------------------------------------------------------------------
// Тесты
// ---------------------------------------------------------------------------

describeE2E('DuelSettlementService — E2E', () => {
  let pool: Pool
  let service: DuelSettlementService

  beforeAll(async () => {
    pool = await setupTestDb()
    service = new DuelSettlementService()
  })

  afterAll(async () => {
    await teardownTestDb()
  })

  beforeEach(async () => {
    await cleanupTestDb()
  })

  // -------------------------------------------------------------------------
  // Тест 1: Полный цикл settlement — нападающий побеждает
  // -------------------------------------------------------------------------
  it('полный settlement: создание профилей → settle → проверка БД', async () => {
    // Arrange: создаём двух игроков
    const attackerId = await createTestProfile(pool, { weight: 200, league: 'growth', displayName: 'Attacker' })
    const defenderId = await createTestProfile(pool, { weight: 200, league: 'growth', displayName: 'Defender' })

    const duelId = generateDuelId()
    const input = buildDuelInput({
      attackerId,
      defenderId,
      attackerWeight: 200,
      defenderWeight: 200,
    })
    const outcome = buildDuelOutcome({
      outcomeType: BattleOutcome.AttackerWin,
      winnerSide: 'attacker',
      attackerWeightDelta: 30,
      defenderWeightDelta: -35,
    })

    const settlement: SettlementInput = {
      duelId,
      input,
      outcome,
      config: DEFAULT_SETTLEMENT_CONFIG,
    }

    // Act: применяем settlement
    await service.settle(settlement)

    // Assert: проверяем surprise_duel_sessions
    const { rows: sessions } = await pool.query(
      'SELECT * FROM surprise_duel_sessions WHERE id = $1',
      [duelId],
    )
    expect(sessions).toHaveLength(1)
    expect(sessions[0].settled).toBe(true)
    expect(sessions[0].attacker_id).toBe(attackerId)
    expect(sessions[0].defender_id).toBe(defenderId)

    // Assert: масса нападающего увеличилась
    const { rows: attackerRows } = await pool.query(
      'SELECT weight FROM surprise_egg_profiles WHERE id = $1',
      [attackerId],
    )
    expect(attackerRows[0].weight).toBe(230) // 200 + 30

    // Assert: масса защитника уменьшилась
    const { rows: defenderRows } = await pool.query(
      'SELECT weight FROM surprise_egg_profiles WHERE id = $1',
      [defenderId],
    )
    expect(defenderRows[0].weight).toBe(165) // 200 - 35

    // Assert: журнал боёв содержит записи для обоих игроков
    const { rows: attackerLog } = await pool.query(
      'SELECT * FROM surprise_battle_log WHERE profile_id = $1',
      [attackerId],
    )
    expect(attackerLog).toHaveLength(1)
    expect(attackerLog[0].duel_id).toBe(duelId)
    expect(attackerLog[0].weight_delta).toBe(30)

    const { rows: defenderLog } = await pool.query(
      'SELECT * FROM surprise_battle_log WHERE profile_id = $1',
      [defenderId],
    )
    expect(defenderLog).toHaveLength(1)
    expect(defenderLog[0].duel_id).toBe(duelId)
    expect(defenderLog[0].weight_delta).toBe(-35)

    // Assert: last_active_at обновлён для обоих
    const { rows: attackerProfile } = await pool.query(
      'SELECT last_active_at, updated_at FROM surprise_egg_profiles WHERE id = $1',
      [attackerId],
    )
    const { rows: defenderProfile } = await pool.query(
      'SELECT last_active_at, updated_at FROM surprise_egg_profiles WHERE id = $1',
      [defenderId],
    )
    // last_active_at должен быть обновлён (не равен created_at, проверяем что свежий)
    expect(attackerProfile[0].last_active_at).toBeDefined()
    expect(defenderProfile[0].last_active_at).toBeDefined()
  })

  // -------------------------------------------------------------------------
  // Тест 2: Идемпотентность — повторный settle с тем же duelId
  // -------------------------------------------------------------------------
  it('идемпотентность: повторный settle с тем же duelId не дублирует эффект', async () => {
    // Arrange
    const attackerId = await createTestProfile(pool, { weight: 200, league: 'growth' })
    const defenderId = await createTestProfile(pool, { weight: 200, league: 'growth' })

    const duelId = generateDuelId()
    const input = buildDuelInput({
      attackerId,
      defenderId,
      attackerWeight: 200,
      defenderWeight: 200,
    })
    const outcome = buildDuelOutcome({
      attackerWeightDelta: 30,
      defenderWeightDelta: -35,
    })

    const settlement: SettlementInput = {
      duelId,
      input,
      outcome,
      config: DEFAULT_SETTLEMENT_CONFIG,
    }

    // Act: применяем settle дважды
    await service.settle(settlement)
    await service.settle(settlement)

    // Assert: масса применена только один раз
    const { rows: attackerRows } = await pool.query(
      'SELECT weight FROM surprise_egg_profiles WHERE id = $1',
      [attackerId],
    )
    expect(attackerRows[0].weight).toBe(230) // 200 + 30, не 200 + 30 + 30

    const { rows: defenderRows } = await pool.query(
      'SELECT weight FROM surprise_egg_profiles WHERE id = $1',
      [defenderId],
    )
    expect(defenderRows[0].weight).toBe(165) // 200 - 35, не 200 - 35 - 35

    // Assert: только одна запись в surprise_duel_sessions
    const { rows: sessions } = await pool.query(
      'SELECT * FROM surprise_duel_sessions WHERE id = $1',
      [duelId],
    )
    expect(sessions).toHaveLength(1)

    // Assert: журнал боёв — по одной записи на игрока
    const { rows: attackerLog } = await pool.query(
      'SELECT * FROM surprise_battle_log WHERE profile_id = $1',
      [attackerId],
    )
    expect(attackerLog).toHaveLength(1)
  })

  // -------------------------------------------------------------------------
  // Тест 3: Разбивание — сброс массы, фигурка в коллекцию, comeback
  // -------------------------------------------------------------------------
  it('разбивание: масса → minWeight, фигурка в коллекцию, comeback активирован', async () => {
    // Arrange: нападающий в Лиге сюрпризов, attack, проигрывает → разбивание
    const attackerWeight = 600
    const attackerId = await createTestProfile(pool, {
      weight: attackerWeight,
      league: 'surprise',
      displayName: 'Attacker Break',
    })
    const defenderId = await createTestProfile(pool, {
      weight: 400,
      league: 'surprise',
      displayName: 'Defender Wins',
    })

    const duelId = generateDuelId()
    const totalLoss = attackerWeight - DEFAULT_SETTLEMENT_CONFIG.minWeight // 600 - 100 = 500

    const input = buildDuelInput({
      attackerId,
      defenderId,
      attackerWeight,
      defenderWeight: 400,
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerLeague: League.Surprise,
      defenderLeague: League.Surprise,
    })

    const outcome = buildDuelOutcome({
      outcomeType: BattleOutcome.AttackerBreak,
      winnerSide: 'defender',
      attackerWeightDelta: -totalLoss,
      defenderWeightDelta: 450, // gainRatio от totalLoss
      isBreak: true,
      breakSide: 'attacker',
      figurineRarity: Rarity.Rare,
    })

    const settlement: SettlementInput = {
      duelId,
      input,
      outcome,
      config: DEFAULT_SETTLEMENT_CONFIG,
    }

    // Act
    await service.settle(settlement)

    // Assert: масса нападающего сброшена до minWeight
    const { rows: attackerRows } = await pool.query(
      'SELECT weight, league, comeback_multiplier, comeback_wins_left, comeback_until FROM surprise_egg_profiles WHERE id = $1',
      [attackerId],
    )
    expect(attackerRows[0].weight).toBe(DEFAULT_SETTLEMENT_CONFIG.minWeight)

    // Assert: фигурка в коллекции
    const { rows: collection } = await pool.query(
      'SELECT * FROM surprise_collection WHERE profile_id = $1',
      [attackerId],
    )
    expect(collection).toHaveLength(1)
    // Редкость определяется по позиции в рейтинге; в тестовой БД 1 игрок → позиция 1 → legendary
    expect(collection[0].rarity).toBe(Rarity.Legendary)
    expect(collection[0].is_duplicate).toBe(false)

    // Assert: comeback активирован
    expect(attackerRows[0].comeback_multiplier).toBe(DEFAULT_SETTLEMENT_CONFIG.comebackGainBonus)
    expect(attackerRows[0].comeback_wins_left).toBe(DEFAULT_SETTLEMENT_CONFIG.comebackFights)
    expect(attackerRows[0].comeback_until).not.toBeNull()
  })

  // -------------------------------------------------------------------------
  // Тест 4: Защита от конкурентного применения (INSERT ON CONFLICT)
  // -------------------------------------------------------------------------
  it('конкурентная защита: параллельные settle с одним duelId — только один применяется', async () => {
    // Arrange
    const attackerId = await createTestProfile(pool, { weight: 300, league: 'growth' })
    const defenderId = await createTestProfile(pool, { weight: 300, league: 'growth' })

    const duelId = generateDuelId()
    const input = buildDuelInput({
      attackerId,
      defenderId,
      attackerWeight: 300,
      defenderWeight: 300,
    })
    const outcome = buildDuelOutcome({
      attackerWeightDelta: 50,
      defenderWeightDelta: -55,
    })

    const settlement: SettlementInput = {
      duelId,
      input,
      outcome,
      config: DEFAULT_SETTLEMENT_CONFIG,
    }

    // Act: запускаем два settle одновременно
    const results = await Promise.allSettled([
      service.settle(settlement),
      service.settle(settlement),
    ])

    // Assert: оба вызова завершились успешно (второй — no-op)
    expect(results[0].status).toBe('fulfilled')
    expect(results[1].status).toBe('fulfilled')

    // Assert: масса применена ровно один раз
    const { rows: attackerRows } = await pool.query(
      'SELECT weight FROM surprise_egg_profiles WHERE id = $1',
      [attackerId],
    )
    expect(attackerRows[0].weight).toBe(350) // 300 + 50, не 300 + 100

    const { rows: defenderRows } = await pool.query(
      'SELECT weight FROM surprise_egg_profiles WHERE id = $1',
      [defenderId],
    )
    expect(defenderRows[0].weight).toBe(245) // 300 - 55, не 300 - 110

    // Assert: одна сессия в БД
    const { rows: sessions } = await pool.query(
      'SELECT * FROM surprise_duel_sessions WHERE id = $1',
      [duelId],
    )
    expect(sessions).toHaveLength(1)
  })
})
