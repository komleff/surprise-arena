// ============================================================================
// Тесты DuelResolver — Арена Сюрпризов
// Покрытие полной матрицы исходов (Архитектура 7.1, GDD 7–8)
// ============================================================================

import { describe, it, expect } from 'vitest'
import { Action, BattleOutcome, League, DuelMode } from '@surprise-arena/shared'
import { resolve, DuelInput, DuelConfig, DuelOutcome } from './DuelResolver'

// ---------------------------------------------------------------------------
// Конфигурация из balance.json
// ---------------------------------------------------------------------------
const DEFAULT_CONFIG: DuelConfig = {
  lossPct: 0.35,
  gainRatio: 0.90,
  fleeTaxPct: 0.05,
  minChance: 0.025,
  k: 1.0,
  actionShiftAA: 0.0,
  actionShiftAD: -0.30,
  baseFlee: 0.40,
  fleeWeightFactor: 0.30,
  minWeight: 100,
  surpriseExitThreshold: 300,
  attackerChoiceTimeout: 15,
  premiumGainBonus: 0.5,
  vipGainBonus: 1.0,
  responseTimeout: 20,
}

// ---------------------------------------------------------------------------
// Базовый ввод для переиспользования в тестах
// ---------------------------------------------------------------------------
function baseInput(overrides: Partial<DuelInput> = {}): DuelInput {
  return {
    attackerId: 'attacker-1',
    defenderId: 'defender-1',
    attackerWeight: 500,
    defenderWeight: 500,
    attackerAction: Action.Attack,
    defenderAction: Action.Defend,
    attackerLeague: League.Surprise,
    defenderLeague: League.Surprise,
    isBotDefender: false,
    mode: DuelMode.Hunt,
    attackerDisplayName: 'Атакующий',
    defenderDisplayName: 'Защитник',
    attackerComebackActive: false,
    defenderComebackActive: false,
    attackerComebackMultiplier: 2.0,
    defenderComebackMultiplier: 2.0,
    attackerPremiumActive: false,
    attackerVipActive: false,
    defenderPremiumActive: false,
    defenderVipActive: false,
    premiumGainBonus: 0.5,
    vipGainBonus: 1.0,
    ...overrides,
  }
}

// ---------------------------------------------------------------------------
// 1. Flee + Defend → FleeSuccess, налог 5% (Арх. 7.1, GDD 7.4)
// ---------------------------------------------------------------------------
describe('flee + defend → FleeSuccess', () => {
  it('побег автоматически успешен, нападающий теряет 5% массы', () => {
    const input = baseInput({
      attackerAction: Action.Flee,
      defenderAction: Action.Defend,
      attackerWeight: 1000,
    })

    const result = resolve(input, DEFAULT_CONFIG)

    expect(result.outcomeType).toBe(BattleOutcome.FleeSuccess)
    expect(result.winnerSide).toBe('none')
    expect(result.fleeSucceeded).toBe(true)
    // Налог: 1000 * 0.05 = 50
    expect(result.attackerWeightDelta).toBeCloseTo(-50, 2)
    expect(result.defenderWeightDelta).toBe(0)
    expect(result.isBreak).toBe(false)
    expect(result.breakSide).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// 2. Flee + Attack → бросок удался → FleeSuccess (GDD 7.4)
// ---------------------------------------------------------------------------
describe('flee + attack → побег удался', () => {
  it('при roll < fleeChance побег успешен, только налог 5%', () => {
    const input = baseInput({
      attackerAction: Action.Flee,
      defenderAction: Action.Attack,
      attackerWeight: 500,
      defenderWeight: 500,
    })

    // При равной массе fleeChance = baseFlee = 0.40; roll = 0.0 < 0.40
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    expect(result.outcomeType).toBe(BattleOutcome.FleeSuccess)
    expect(result.winnerSide).toBe('none')
    expect(result.fleeSucceeded).toBe(true)
    // Налог: 500 * 0.05 = 25
    expect(result.attackerWeightDelta).toBeCloseTo(-25, 2)
    expect(result.defenderWeightDelta).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// 3. Flee + Attack → бросок провалился → FleeIntercept (GDD 7.4)
// ---------------------------------------------------------------------------
describe('flee + attack → побег перехвачен', () => {
  it('при roll >= fleeChance — налог + боевая потеря от остатка', () => {
    const input = baseInput({
      attackerAction: Action.Flee,
      defenderAction: Action.Attack,
      attackerWeight: 1000,
      defenderWeight: 1000,
    })

    // При равной массе fleeChance = 0.40; roll = 0.99 >= 0.40 → перехвачен
    const result = resolve(input, DEFAULT_CONFIG, 0.99)

    expect(result.outcomeType).toBe(BattleOutcome.FleeIntercept)
    expect(result.winnerSide).toBe('defender')
    expect(result.fleeSucceeded).toBe(false)

    // Расчёт по GDD 7.4 (с округлением):
    // Налог: floor(1000 * 0.05) = 50. Остаток: 950.
    // Боевая потеря: floor(950 * 0.35) = floor(332.5) = 332
    // Награда защитнику: round(332 * 0.90) = round(298.8) = 299
    // Суммарная потеря нападающего: 50 + 332 = 382
    expect(result.attackerWeightDelta).toBe(-382)
    expect(result.defenderWeightDelta).toBe(299)
    // Перехват не даёт фигурку (GDD 7.4)
    expect(result.isBreak).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// 4. Attack + Defend → нападающий победил (Арх. 7.1, GDD 7.3)
// ---------------------------------------------------------------------------
describe('attack + defend → нападающий победил', () => {
  it('массообмен с учётом порога удержания для защитника в Лиге сюрпризов', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 800,
      defenderWeight: 600,
      defenderLeague: League.Surprise,
    })

    // roll = 0.0 → нападающий побеждает (winChance > 0.0 при большей массе)
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    expect(result.outcomeType).toBe(BattleOutcome.DefendLose)
    expect(result.winnerSide).toBe('attacker')

    // Потеря защитника: defend в Surprise → порог удержания
    // nominalLoss = 600 * 0.35 = 210
    // maxByThreshold = 600 - 300 = 300
    // maxByMinWeight = 600 - 100 = 500
    // actualLoss = min(210, 300, 500) = 210
    // Награда: 210 * 0.90 = 189
    expect(result.defenderWeightDelta).toBeCloseTo(-210, 2)
    expect(result.attackerWeightDelta).toBeCloseTo(189, 2)
    // Defend не даёт разбивания (GDD 7.5)
    expect(result.isBreak).toBe(false)
    expect(result.fleeSucceeded).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// 5. Attack + Defend → защитник удержался — DefendHold (GDD 7.3)
// ---------------------------------------------------------------------------
describe('attack + defend → защитник удержался', () => {
  it('нападающий проиграл, защитник не получает награду (defendHoldGainPct = 0)', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 500,
      defenderWeight: 500,
      attackerLeague: League.Growth,
    })

    // roll = 0.99 → нападающий проигрывает
    const result = resolve(input, DEFAULT_CONFIG, 0.99)

    expect(result.outcomeType).toBe(BattleOutcome.DefendHold)
    expect(result.winnerSide).toBe('defender')

    // Потеря нападающего: 500 * 0.35 = 175
    expect(result.attackerWeightDelta).toBeCloseTo(-175, 2)
    // Защитник с defend не получает награду
    expect(result.defenderWeightDelta).toBe(0)
    // Growth + attack → нет разбивания
    expect(result.isBreak).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// 6. Attack + Attack → нападающий победил (Арх. 7.1)
// ---------------------------------------------------------------------------
describe('attack + attack → нападающий победил', () => {
  it('стандартный массообмен без защитного бонуса', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerWeight: 500,
      defenderWeight: 500,
      defenderLeague: League.Growth,
    })

    // roll = 0.0 → нападающий побеждает
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    expect(result.outcomeType).toBe(BattleOutcome.DefenderLose)
    expect(result.winnerSide).toBe('attacker')

    // Потеря защитника: floor(500 * 0.35) = 175
    // Награда: round(175 * 0.90) = round(157.5) = 158
    expect(result.defenderWeightDelta).toBe(-175)
    expect(result.attackerWeightDelta).toBe(158)
    // Growth → нет разбивания
    expect(result.isBreak).toBe(false)
    expect(result.fleeSucceeded).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// 7. Attack + Attack → нападающий проиграл, Growth League → нет разбивания
// ---------------------------------------------------------------------------
describe('attack + attack → нападающий проиграл в Лиге роста', () => {
  it('AttackerLose без разбивания', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerWeight: 500,
      defenderWeight: 500,
      attackerLeague: League.Growth,
    })

    // roll = 0.99 → нападающий проигрывает
    const result = resolve(input, DEFAULT_CONFIG, 0.99)

    expect(result.outcomeType).toBe(BattleOutcome.AttackerLose)
    expect(result.winnerSide).toBe('defender')

    // Потеря нападающего: floor(500 * 0.35) = 175
    // Награда защитнику: round(175 * 0.90) = 158
    expect(result.attackerWeightDelta).toBe(-175)
    expect(result.defenderWeightDelta).toBe(158)
    expect(result.isBreak).toBe(false)
    expect(result.breakSide).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// 8. Attack + Attack → нападающий проиграл, Surprise → AttackerBreak
// ---------------------------------------------------------------------------
describe('attack + attack → нападающий разбит в Лиге сюрпризов', () => {
  it('масса сбрасывается до minWeight (100 г), выпадает фигурка', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerWeight: 600,
      defenderWeight: 600,
      attackerLeague: League.Surprise,
    })

    // roll = 0.99 → нападающий проигрывает
    const result = resolve(input, DEFAULT_CONFIG, 0.99)

    expect(result.outcomeType).toBe(BattleOutcome.AttackerBreak)
    expect(result.winnerSide).toBe('defender')
    expect(result.isBreak).toBe(true)
    expect(result.breakSide).toBe('attacker')

    // Разбивание: потеря = 600 - 100 = 500
    // Награда защитнику: 500 * 0.90 = 450
    expect(result.attackerWeightDelta).toBeCloseTo(-500, 2)
    expect(result.defenderWeightDelta).toBeCloseTo(450, 2)

    // Редкость фигурки определяется CollectionService
    expect(result.figurineRarity).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// 9. Attack + Attack → защитник проиграл, Surprise → DefenderBreak
// ---------------------------------------------------------------------------
describe('attack + attack → защитник разбит в Лиге сюрпризов', () => {
  it('масса защитника сбрасывается до minWeight', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerWeight: 700,
      defenderWeight: 500,
      defenderLeague: League.Surprise,
    })

    // roll = 0.0 → нападающий побеждает → защитник проигрывает
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    expect(result.outcomeType).toBe(BattleOutcome.DefenderBreak)
    expect(result.winnerSide).toBe('attacker')
    expect(result.isBreak).toBe(true)
    expect(result.breakSide).toBe('defender')

    // Разбивание: потеря = 500 - 100 = 400
    // Награда нападающему: 400 * 0.90 = 360
    expect(result.defenderWeightDelta).toBeCloseTo(-400, 2)
    expect(result.attackerWeightDelta).toBeCloseTo(360, 2)
  })
})

// ---------------------------------------------------------------------------
// 10. Порог удержания при defend: 400 г → потеря не более 100 г (GDD 7.3)
// ---------------------------------------------------------------------------
describe('порог удержания при defend', () => {
  it('защитник 400 г с defend в Surprise теряет max 100 г (до порога 300)', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 800,
      defenderWeight: 400,
      defenderLeague: League.Surprise,
    })

    // roll = 0.0 → нападающий побеждает
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    expect(result.outcomeType).toBe(BattleOutcome.DefendLose)

    // nominalLoss = 400 * 0.35 = 140
    // maxByThreshold = 400 - 300 = 100
    // actualLoss = min(140, 100) = 100
    expect(result.defenderWeightDelta).toBeCloseTo(-100, 2)
    // Награда: 100 * 0.90 = 90
    expect(result.attackerWeightDelta).toBeCloseTo(90, 2)
  })

  it('защитник на пороге (300 г) с defend теряет 0', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 800,
      defenderWeight: 300,
      defenderLeague: League.Surprise,
    })

    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    expect(result.outcomeType).toBe(BattleOutcome.DefendLose)
    // maxByThreshold = 300 - 300 = 0 → потеря 0
    expect(result.defenderWeightDelta).toBeCloseTo(0, 10)
    expect(result.attackerWeightDelta).toBeCloseTo(0, 10)
  })
})

// ---------------------------------------------------------------------------
// 11. Усиление comeback удваивает награду (GDD 7.6)
// ---------------------------------------------------------------------------
describe('comeback bonus', () => {
  it('удваивает награду победителю (нападающий с comeback)', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerWeight: 500,
      defenderWeight: 500,
      attackerComebackActive: true,
      attackerComebackMultiplier: 2.0,
      defenderLeague: League.Growth,
    })

    // roll = 0.0 → нападающий побеждает
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    // Потеря защитника: floor(500 * 0.35) = 175
    // Базовая награда: round(175 * 0.90) = 158
    // С comeback ×2: round(158 * 2) = 316
    expect(result.attackerWeightDelta).toBe(316)
    expect(result.defenderWeightDelta).toBe(-175)
  })

  it('удваивает награду победителю (защитник с comeback)', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerWeight: 500,
      defenderWeight: 500,
      defenderComebackActive: true,
      defenderComebackMultiplier: 2.0,
      attackerLeague: League.Growth,
    })

    // roll = 0.99 → нападающий проигрывает → защитник побеждает
    const result = resolve(input, DEFAULT_CONFIG, 0.99)

    // Потеря нападающего: floor(500 * 0.35) = 175
    // Базовая награда: round(175 * 0.90) = 158
    // С comeback ×2: round(158 * 2) = 316
    expect(result.defenderWeightDelta).toBe(316)
    expect(result.attackerWeightDelta).toBe(-175)
  })

  it('работает в Лиге сюрпризов (attack vs defend, defend-hold)', () => {
    // Защитник на пороге Лиги сюрпризов (310г) — calcDefendHold ограничивает потерю
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 400,
      defenderWeight: 310,
      attackerComebackActive: true,
      attackerComebackMultiplier: 2.0,
      attackerLeague: League.Surprise,
      defenderLeague: League.Surprise,
    })

    // roll = 0.0 → нападающий побеждает
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    // calcDefendHold(310, 300, 0.35, 100): nominalLoss=108.5, maxByThreshold=10, maxByMinWeight=210
    // actualLoss = floor(min(108.5, 10, 210)) = 10
    // gain = round(10 * 0.90) = 9
    // С comeback ×2: round(9 * 2) = 18
    expect(result.defenderWeightDelta).toBe(-10)
    expect(result.attackerWeightDelta).toBe(18)
  })

  it('работает в Лиге сюрпризов (attack vs attack → defender break)', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerWeight: 400,
      defenderWeight: 500,
      attackerComebackActive: true,
      attackerComebackMultiplier: 2.0,
      attackerLeague: League.Surprise,
      defenderLeague: League.Surprise,
    })

    // roll = 0.0 → нападающий побеждает, защитник в Surprise + attack → break
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    // Защитник разбит: totalLoss = 500 - 100 (minWeight) = 400
    // gain = round(400 * 0.90) = 360
    // С comeback ×2: round(360 * 2) = 720
    expect(result.isBreak).toBe(true)
    expect(result.breakSide).toBe('defender')
    expect(result.attackerWeightDelta).toBe(720)
    expect(result.defenderWeightDelta).toBe(-400)
  })

  it('НЕ работает против ботов (GDD 7.6)', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerWeight: 500,
      defenderWeight: 500,
      isBotDefender: true,
      attackerComebackActive: true,
      attackerComebackMultiplier: 2.0,
      defenderLeague: League.Growth,
    })

    // roll = 0.0 → нападающий побеждает
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    // Без comeback: round(175 * 0.90) = 158 (множитель не применяется)
    expect(result.attackerWeightDelta).toBe(158)
  })
})

// ---------------------------------------------------------------------------
// 12. Premium/VIP gain bonus (GDD 7.6, 11.4)
// ---------------------------------------------------------------------------
describe('premium/VIP gain bonus', () => {
  it('Premium ×1.5 в Лиге роста', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 300,
      defenderWeight: 300,
      attackerLeague: League.Growth,
      defenderLeague: League.Growth,
      attackerPremiumActive: true,
    })

    // roll = 0.0 → нападающий побеждает
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    // loss = floor(300 * 0.35) = 105
    // baseGain = round(105 * 0.90) = 95 (если round(94.5) = 95)
    // Правильно: round(105 * 0.9) = round(94.5) = 95
    // С premium ×1.5: round(95 * 1.5) = round(142.5) = 143
    expect(result.attackerWeightDelta).toBe(143)
  })

  it('Premium НЕ работает в Лиге сюрпризов', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 500,
      defenderWeight: 500,
      attackerLeague: League.Surprise,
      defenderLeague: League.Surprise,
      attackerPremiumActive: true,
    })

    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    // calcDefendHold(500, 300, 0.35, 100): nominalLoss=175, maxByThreshold=200, maxByMinWeight=400
    // actualLoss = floor(min(175, 200, 400)) = 175
    // gain = round(175 * 0.90) = 158
    // Premium не работает в Surprise → без бонуса
    expect(result.attackerWeightDelta).toBe(158)
  })

  it('VIP ×2 во всех лигах (Surprise)', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 500,
      defenderWeight: 500,
      attackerLeague: League.Surprise,
      defenderLeague: League.Surprise,
      attackerVipActive: true,
    })

    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    // loss = 175, baseGain = round(175 * 0.90) = 158
    // С VIP (vipGainBonus=1.0): round(158 * 2.0) = 316
    expect(result.attackerWeightDelta).toBe(316)
  })

  it('VIP + Comeback = ×3.0 (аддитивный стак)', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerWeight: 500,
      defenderWeight: 500,
      attackerLeague: League.Growth,
      defenderLeague: League.Growth,
      attackerVipActive: true,
      attackerComebackActive: true,
      attackerComebackMultiplier: 2.0,
    })

    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    // loss = 175, baseGain = round(175 * 0.90) = 158
    // bonusSum = (2.0 - 1) + 1.0 = 2.0 → multiplier = 3.0
    // gain = round(158 * 3.0) = 474
    expect(result.attackerWeightDelta).toBe(474)
  })

  it('Premium + Comeback = ×2.5 в Growth', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 300,
      defenderWeight: 300,
      attackerLeague: League.Growth,
      defenderLeague: League.Growth,
      attackerPremiumActive: true,
      attackerComebackActive: true,
      attackerComebackMultiplier: 2.0,
    })

    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    // loss = 105, baseGain = 95
    // bonusSum = 1.0 + 0.5 = 1.5 → multiplier = 2.5
    // gain = round(95 * 2.5) = round(237.5) = 238
    expect(result.attackerWeightDelta).toBe(238)
  })

  it('НЕ работает против ботов', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 300,
      defenderWeight: 300,
      attackerLeague: League.Growth,
      defenderLeague: League.Growth,
      isBotDefender: true,
      attackerVipActive: true,
    })

    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    // Против ботов бонусы не применяются
    // loss = 105, gain = round(105 * 0.90) = 95
    expect(result.attackerWeightDelta).toBe(95)
  })
})

// ---------------------------------------------------------------------------
// 12b. comebackInSurpriseLeague — конфиг-флаг (BUG-7)
// ---------------------------------------------------------------------------
describe('comebackInSurpriseLeague конфиг-флаг', () => {
  it('comeback работает в Surprise при comebackInSurpriseLeague=true', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 500,
      defenderWeight: 500,
      attackerLeague: League.Surprise,
      defenderLeague: League.Surprise,
      attackerComebackActive: true,
      attackerComebackMultiplier: 2.0,
    })
    const config = { ...DEFAULT_CONFIG, comebackInSurpriseLeague: true }
    const result = resolve(input, config, 0.0)

    // baseGain = 158, comeback ×2: round(158 * 2.0) = 316
    expect(result.attackerWeightDelta).toBe(316)
  })

  it('comeback НЕ работает в Surprise при comebackInSurpriseLeague=false', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 500,
      defenderWeight: 500,
      attackerLeague: League.Surprise,
      defenderLeague: League.Surprise,
      attackerComebackActive: true,
      attackerComebackMultiplier: 2.0,
    })
    const config = { ...DEFAULT_CONFIG, comebackInSurpriseLeague: false }
    const result = resolve(input, config, 0.0)

    // baseGain = 158, comeback отключён в Surprise → без бонуса
    expect(result.attackerWeightDelta).toBe(158)
  })

  it('comeback работает в Growth даже при comebackInSurpriseLeague=false', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 300,
      defenderWeight: 300,
      attackerLeague: League.Growth,
      defenderLeague: League.Growth,
      attackerComebackActive: true,
      attackerComebackMultiplier: 2.0,
    })
    const config = { ...DEFAULT_CONFIG, comebackInSurpriseLeague: false }
    const result = resolve(input, config, 0.0)

    // loss = 105, baseGain = 95, comeback ×2: round(95 * 2.0) = 190
    expect(result.attackerWeightDelta).toBe(190)
  })

  it('VIP приоритет над Premium при одновременной активности (BUG-8)', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 500,
      defenderWeight: 500,
      attackerLeague: League.Surprise,
      defenderLeague: League.Surprise,
      attackerVipActive: true,
      attackerPremiumActive: true,
    })
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    // VIP (×2) должен применяться, а не Premium (×1.5)
    // baseGain = 158, VIP: round(158 * 2.0) = 316
    expect(result.attackerWeightDelta).toBe(316)
  })
})

// ---------------------------------------------------------------------------
// 13. Минимальная масса: не ниже 100 г (balance.json)
// ---------------------------------------------------------------------------
describe('минимальная масса — не ниже minWeight', () => {
  it('при массе на минимуме потеря = 0', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerWeight: 100,
      defenderWeight: 500,
      attackerLeague: League.Growth,
    })

    // roll = 0.99 → нападающий проигрывает
    const result = resolve(input, DEFAULT_CONFIG, 0.99)

    // Потеря нападающего: calcLoss(100, 0.35, 100) = min(35, 0) = 0
    expect(result.attackerWeightDelta).toBeCloseTo(0, 10)
    // Награда защитнику: 0 * 0.90 = 0
    expect(result.defenderWeightDelta).toBeCloseTo(0, 10)
  })

  it('налог за побег не опускает ниже minWeight', () => {
    const input = baseInput({
      attackerAction: Action.Flee,
      defenderAction: Action.Defend,
      attackerWeight: 100,
    })

    const result = resolve(input, DEFAULT_CONFIG)

    // calcFleeTax(100, 0.05, 100) = min(5, 0) = 0
    expect(result.attackerWeightDelta).toBeCloseTo(0, 10)
    expect(result.outcomeType).toBe(BattleOutcome.FleeSuccess)
  })
})

// ---------------------------------------------------------------------------
// Дополнительные граничные случаи
// ---------------------------------------------------------------------------
describe('граничные случаи', () => {
  it('attack + defend → нападающий проиграл в Surprise → AttackerBreak', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 500,
      defenderWeight: 500,
      attackerLeague: League.Surprise,
    })

    // roll = 0.99 → нападающий проигрывает; он выбрал attack + Surprise → разбивание
    const result = resolve(input, DEFAULT_CONFIG, 0.99)

    expect(result.outcomeType).toBe(BattleOutcome.AttackerBreak)
    expect(result.isBreak).toBe(true)
    expect(result.breakSide).toBe('attacker')
    // Масса сбрасывается: 500 - 100 = 400
    expect(result.attackerWeightDelta).toBeCloseTo(-400, 2)
    // Защитник с defend не получает награду
    expect(result.defenderWeightDelta).toBe(0)
  })

  it('перехват побега: comeback защитника удваивает награду', () => {
    const input = baseInput({
      attackerAction: Action.Flee,
      defenderAction: Action.Attack,
      attackerWeight: 1000,
      defenderWeight: 1000,
      defenderComebackActive: true,
      defenderComebackMultiplier: 2.0,
    })

    // roll = 0.99 → побег перехвачен
    const result = resolve(input, DEFAULT_CONFIG, 0.99)

    expect(result.outcomeType).toBe(BattleOutcome.FleeIntercept)
    // Базовая награда: round(332 * 0.90) = 299
    // С comeback ×2: round(299 * 2) = 598
    expect(result.defenderWeightDelta).toBe(598)
  })

  it('перехват побега: comeback НЕ работает против бота', () => {
    const input = baseInput({
      attackerAction: Action.Flee,
      defenderAction: Action.Attack,
      attackerWeight: 1000,
      defenderWeight: 1000,
      isBotDefender: true,
      defenderComebackActive: true,
      defenderComebackMultiplier: 2.0,
    })

    // roll = 0.99 → побег перехвачен
    const result = resolve(input, DEFAULT_CONFIG, 0.99)

    // Без comeback: round(332 * 0.90) = 299
    expect(result.defenderWeightDelta).toBe(299)
  })

  it('defend в Лиге роста: обычная потеря без порога удержания', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Defend,
      attackerWeight: 800,
      defenderWeight: 400,
      defenderLeague: League.Growth,
    })

    // roll = 0.0 → нападающий побеждает
    const result = resolve(input, DEFAULT_CONFIG, 0.0)

    expect(result.outcomeType).toBe(BattleOutcome.DefendLose)
    // Growth → обычная потеря: 400 * 0.35 = 140 (порог не применяется)
    expect(result.defenderWeightDelta).toBeCloseTo(-140, 2)
    expect(result.attackerWeightDelta).toBeCloseTo(126, 2) // 140 * 0.90
  })

  it('attack + attack: оба в Surprise, нападающий проиграл → AttackerBreak, не DefenderBreak', () => {
    const input = baseInput({
      attackerAction: Action.Attack,
      defenderAction: Action.Attack,
      attackerWeight: 500,
      defenderWeight: 500,
      attackerLeague: League.Surprise,
      defenderLeague: League.Surprise,
    })

    // roll = 0.99 → нападающий проигрывает
    const result = resolve(input, DEFAULT_CONFIG, 0.99)

    // Проигравший — нападающий, он в Surprise + attack → разбивание
    expect(result.outcomeType).toBe(BattleOutcome.AttackerBreak)
    expect(result.breakSide).toBe('attacker')
    // Потеря: 500 - 100 = 400
    expect(result.attackerWeightDelta).toBeCloseTo(-400, 2)
    // Награда защитнику: 400 * 0.90 = 360
    expect(result.defenderWeightDelta).toBeCloseTo(360, 2)
  })
})
