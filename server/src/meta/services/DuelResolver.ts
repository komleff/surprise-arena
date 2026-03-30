// ============================================================================
// DuelResolver — чистый сервис расчёта исхода боя
// Архитектура 7.1–7.4, GDD 7–8
// Без БД, без side-effects. Полностью тестируемый в изоляции.
// ============================================================================

import {
  Action,
  BattleOutcome,
  League,
  DuelMode,
  calcWinChance,
  calcFleeSuccess,
  calcLoss,
  calcGain,
  calcFleeTax,
  calcDefendHold,
} from '@surprise-arena/shared'

// ---------------------------------------------------------------------------
// Входные и выходные типы
// ---------------------------------------------------------------------------

/** Параметры боя для расчёта исхода */
export interface DuelInput {
  attackerId: string
  defenderId: string | null // null для ботов
  attackerWeight: number    // масса-снимок при создании комнаты
  defenderWeight: number    // масса-снимок при создании комнаты
  attackerAction: Action    // attack или flee
  defenderAction: Action    // defend или attack
  attackerLeague: League
  defenderLeague: League
  isBotDefender: boolean
  mode: DuelMode
  // Отображаемые имена участников (для журнала боёв)
  attackerDisplayName: string
  defenderDisplayName: string
  // Усиление после разбивания (comeback)
  attackerComebackActive: boolean
  defenderComebackActive: boolean
  attackerComebackMultiplier: number
  defenderComebackMultiplier: number
  // Premium/VIP статус
  attackerPremiumActive: boolean
  attackerVipActive: boolean
  defenderPremiumActive: boolean
  defenderVipActive: boolean
  // Бонусы из конфига
  premiumGainBonus: number
  vipGainBonus: number
}

/** Результат расчёта боя */
export interface DuelOutcome {
  outcomeType: BattleOutcome
  winnerSide: 'attacker' | 'defender' | 'none'
  // Изменение массы (положительное = получено, отрицательное = потеряно)
  attackerWeightDelta: number
  defenderWeightDelta: number
  // Разбивание
  isBreak: boolean
  breakSide: 'attacker' | 'defender' | null
  // Фигурка (определяется CollectionService по позиции)
  figurineRarity: string | null
  // Результат побега
  fleeSucceeded: boolean | null
  // Фейковая победа — защитник не теряет массу (rigged matchmaking)
  isRigged?: boolean
}

// ---------------------------------------------------------------------------
// Rigged matchmaking — фейковые победы для новичков (GDD удержание)
// ---------------------------------------------------------------------------

/**
 * Шанс фейковой победы нападающего по его массе.
 * 100-199г: 80%, 200-299г: 70%, 300-399г: 60%, 400+: 0% (честный бой).
 */
function getRiggedWinChance(attackerWeight: number): number {
  if (attackerWeight < 200) return 0.80
  if (attackerWeight < 300) return 0.70
  if (attackerWeight < 400) return 0.60
  return 0
}

/** Конфигурация боевых параметров (из balance.json) */
export interface DuelConfig {
  lossPct: number                 // 0.35
  gainRatio: number               // 0.90
  fleeTaxPct: number              // 0.05
  minChance: number               // 0.025
  k: number                       // 1.0
  actionShiftAA: number           // 0.0
  actionShiftAD: number           // -0.30
  baseFlee: number                // 0.40
  fleeWeightFactor: number        // 0.30
  minWeight: number               // 100
  surpriseExitThreshold: number   // 300
  attackerChoiceTimeout: number   // 15 (секунды)
  responseTimeout: number         // 20 (секунды)
  premiumGainBonus: number        // 0.5
  vipGainBonus: number            // 1.0
  comebackInSurpriseLeague?: boolean  // true — comeback работает во всех лигах
}

// ---------------------------------------------------------------------------
// Основной метод
// ---------------------------------------------------------------------------

/**
 * Рассчитывает исход боя по входным параметрам и конфигурации.
 *
 * @param input  — параметры боя (массы, действия, лиги, comeback)
 * @param config — конфигурация из balance.json
 * @param random — число 0–1 для детерминированного тестирования; если не указано, Math.random()
 * @returns результат боя с дельтами масс и информацией о разбивании
 */
export function resolve(
  input: DuelInput,
  config: DuelConfig,
  random?: number,
): DuelOutcome {
  const roll = random ?? Math.random()

  // Побег — отдельная ветка (GDD 7.4)
  if (input.attackerAction === Action.Flee) {
    return resolveFlee(input, config, roll)
  }

  // Бой: attack vs defend или attack vs attack
  return resolveCombat(input, config, roll, random)
}

// ---------------------------------------------------------------------------
// Хелпер: расчёт gain с бонусами comeback + premium/VIP (GDD 7.6)
// Формула: gain × (1 + comebackBonus + premiumBonus)
// ---------------------------------------------------------------------------

/**
 * Применяет бонусы comeback и premium/VIP к базовому gain.
 * Premium: +0.5 только в Лиге роста. VIP: +1.0 везде.
 * Comeback: по умолчанию везде; если comebackInSurpriseLeague=false — только Growth.
 * Не работает против ботов.
 */
function applyGainBonuses(
  baseGain: number,
  winnerSide: 'attacker' | 'defender',
  input: DuelInput,
  config?: DuelConfig,
): number {
  if (input.isBotDefender) return baseGain

  const isAttackerWinner = winnerSide === 'attacker'
  const comebackActive = isAttackerWinner ? input.attackerComebackActive : input.defenderComebackActive
  const comebackMultiplier = isAttackerWinner ? input.attackerComebackMultiplier : input.defenderComebackMultiplier
  const premiumActive = isAttackerWinner ? input.attackerPremiumActive : input.defenderPremiumActive
  const vipActive = isAttackerWinner ? input.attackerVipActive : input.defenderVipActive
  const winnerLeague = isAttackerWinner ? input.attackerLeague : input.defenderLeague

  let bonusSum = 0

  // Comeback: multiplier=2.0 означает +1.0 бонус (BUG-7)
  // Если comebackInSurpriseLeague=false — только в Growth
  const comebackAllowed = comebackActive && (
    winnerLeague === League.Growth ||
    (config?.comebackInSurpriseLeague ?? true)
  )
  if (comebackAllowed) {
    bonusSum += (comebackMultiplier - 1)
  }

  // Premium: бонус только в Лиге роста
  if (vipActive) {
    bonusSum += input.vipGainBonus
  } else if (premiumActive && winnerLeague === League.Growth) {
    bonusSum += input.premiumGainBonus
  }

  if (bonusSum === 0) return baseGain
  return Math.round(baseGain * (1 + bonusSum))
}

// ---------------------------------------------------------------------------
// Побег (flee) — GDD 7.4, Архитектура 7.1
// ---------------------------------------------------------------------------

/**
 * Расчёт побега.
 * flee vs defend → автоматический успех, налог 5%.
 * flee vs attack → бросок на перехват; успех — налог, провал — налог + боевая потеря.
 */
function resolveFlee(
  input: DuelInput,
  config: DuelConfig,
  roll: number,
): DuelOutcome {
  const tax = calcFleeTax(input.attackerWeight, config.fleeTaxPct, config.minWeight)

  // flee vs defend — побег всегда успешен (Арх. 7.1)
  if (input.defenderAction === Action.Defend) {
    return {
      outcomeType: BattleOutcome.FleeSuccess,
      winnerSide: 'none',
      attackerWeightDelta: -tax,
      defenderWeightDelta: 0,
      isBreak: false,
      breakSide: null,
      figurineRarity: null,
      fleeSucceeded: true,
    }
  }

  // flee vs attack — проверка перехвата (GDD 7.4)
  const fleeChance = calcFleeSuccess(
    input.attackerWeight,
    input.defenderWeight,
    config.baseFlee,
    config.fleeWeightFactor,
  )

  if (roll < fleeChance) {
    // Побег удался — только налог
    return {
      outcomeType: BattleOutcome.FleeSuccess,
      winnerSide: 'none',
      attackerWeightDelta: -tax,
      defenderWeightDelta: 0,
      isBreak: false,
      breakSide: null,
      figurineRarity: null,
      fleeSucceeded: true,
    }
  }

  // Побег перехвачен — налог + боевая потеря от остатка (GDD 7.4)
  const remainingWeight = input.attackerWeight - tax
  const combatLoss = calcLoss(remainingWeight, config.lossPct, config.minWeight)
  let gain = calcGain(combatLoss, config.gainRatio)

  // Бонусы gain для защитника-победителя (GDD 7.6: comeback + premium/VIP)
  gain = applyGainBonuses(gain, 'defender', input, config)

  return {
    outcomeType: BattleOutcome.FleeIntercept,
    winnerSide: 'defender',
    attackerWeightDelta: -(tax + combatLoss),
    defenderWeightDelta: gain,
    isBreak: false,       // Перехват не даёт фигурку (GDD 7.4)
    breakSide: null,
    figurineRarity: null,
    fleeSucceeded: false,
  }
}

// ---------------------------------------------------------------------------
// Бой (combat) — attack vs defend / attack vs attack
// ---------------------------------------------------------------------------

/**
 * Расчёт боевого исхода.
 * attack vs defend — сдвиг actionShiftAD, порог удержания для защитника.
 * attack vs attack — сдвиг actionShiftAA, разбивание возможно для обеих сторон.
 */
function resolveCombat(
  input: DuelInput,
  config: DuelConfig,
  roll: number,
  random?: number,
): DuelOutcome {
  const isDefenderDefend = input.defenderAction === Action.Defend
  const actionShift = isDefenderDefend ? config.actionShiftAD : config.actionShiftAA

  // Шанс победы нападающего (Арх. 7.2)
  const winChance = calcWinChance(
    input.attackerWeight,
    input.defenderWeight,
    actionShift,
    config.minChance,
    config.k,
  )

  let attackerWins = roll < winChance

  // Rigged matchmaking: фейковые победы для новичков (Лига роста)
  // Фейковая победа не затрагивает реального защитника — settlement пропустит списание
  // При тестировании (random передан явно) — rigged отключён для детерминизма
  // Только при охоте, оба в Лиге роста — рейд/реванж и Лига сюрпризов играют честно
  let isRigged = false
  if (!attackerWins && random === undefined
      && input.mode === DuelMode.Hunt
      && input.attackerLeague === League.Growth
      && input.defenderLeague === League.Growth) {
    const riggedChance = getRiggedWinChance(input.attackerWeight)
    if (riggedChance > 0 && Math.random() < riggedChance) {
      attackerWins = true
      isRigged = true
    }
  }

  let outcome: DuelOutcome
  if (isDefenderDefend) {
    outcome = resolveCombatVsDefend(input, config, attackerWins)
  } else {
    outcome = resolveCombatVsAttack(input, config, attackerWins)
  }

  if (isRigged) {
    outcome.isRigged = true
    // При фейковой победе защитник не теряет массу
    outcome.defenderWeightDelta = 0
    // Подавляем разбивание — фейковая победа не должна разбивать реального игрока
    outcome.isBreak = false
    outcome.breakSide = null
    outcome.figurineRarity = null
    // Награда нападающему: обычный gain (не от break) + бонусы premium/VIP
    const riggedLoss = calcLoss(input.defenderWeight, config.lossPct, config.minWeight)
    const riggedBaseGain = calcGain(riggedLoss, config.gainRatio)
    outcome.attackerWeightDelta = applyGainBonuses(riggedBaseGain, 'attacker', input, config)
  }

  return outcome
}

// ---------------------------------------------------------------------------
// attack vs defend — защитный бонус и порог удержания (GDD 7.3)
// ---------------------------------------------------------------------------

function resolveCombatVsDefend(
  input: DuelInput,
  config: DuelConfig,
  attackerWins: boolean,
): DuelOutcome {
  if (attackerWins) {
    // Нападающий победил — защитник с defend теряет с учётом порога
    const defenderInSurprise = input.defenderLeague === League.Surprise
    let loss: number

    if (defenderInSurprise) {
      // Порог удержания: масса не опускается ниже surpriseExitThreshold (GDD 7.3)
      loss = calcDefendHold(
        input.defenderWeight,
        config.surpriseExitThreshold,
        config.lossPct,
        config.minWeight,
      )
    } else {
      // В Лиге роста — обычная потеря
      loss = calcLoss(input.defenderWeight, config.lossPct, config.minWeight)
    }

    let gain = calcGain(loss, config.gainRatio)

    // Бонусы gain для нападающего-победителя (GDD 7.6: comeback + premium/VIP)
    gain = applyGainBonuses(gain, 'attacker', input, config)

    return {
      outcomeType: BattleOutcome.DefendLose,
      winnerSide: 'attacker',
      attackerWeightDelta: gain,
      defenderWeightDelta: -loss,
      isBreak: false,       // Defend не даёт разбивания (GDD 7.5)
      breakSide: null,
      figurineRarity: null,
      fleeSucceeded: null,
    }
  }

  // Защитник устоял — DefendHold (GDD 7.3)
  // Нападающий проиграл, он выбрал attack — проверяем разбивание
  const loss = calcLoss(input.attackerWeight, config.lossPct, config.minWeight)

  // При defend защитник не получает награду (defendHoldGainPct = 0.00)
  // Вся потеря нападающего уходит в поглощение

  // Проверка разбивания нападающего (GDD 7.5)
  const attackerBreaks = checkBreak(input.attackerLeague, input.attackerAction)

  if (attackerBreaks) {
    // Разбивание: масса сбрасывается до minWeight
    const totalLoss = input.attackerWeight - config.minWeight
    return {
      outcomeType: BattleOutcome.AttackerBreak,
      winnerSide: 'defender',
      attackerWeightDelta: -totalLoss,
      defenderWeightDelta: 0, // Defend — награда 0 (Арх. 7.4)
      isBreak: true,
      breakSide: 'attacker',
      figurineRarity: null,   // Определяется CollectionService
      fleeSucceeded: null,
    }
  }

  // Нападающий проиграл без разбивания
  return {
    outcomeType: BattleOutcome.DefendHold,
    winnerSide: 'defender',
    attackerWeightDelta: -loss,
    defenderWeightDelta: 0,   // Defend — награда 0 (Арх. 7.4)
    isBreak: false,
    breakSide: null,
    figurineRarity: null,
    fleeSucceeded: null,
  }
}

// ---------------------------------------------------------------------------
// attack vs attack — без защитного бонуса, разбивание для проигравшего
// ---------------------------------------------------------------------------

function resolveCombatVsAttack(
  input: DuelInput,
  config: DuelConfig,
  attackerWins: boolean,
): DuelOutcome {
  if (attackerWins) {
    // Нападающий победил — защитник проиграл
    const defenderBreaks = checkBreak(input.defenderLeague, input.defenderAction)

    if (defenderBreaks) {
      // Защитник разбит: масса сбрасывается до minWeight
      const totalLoss = input.defenderWeight - config.minWeight
      let gain = calcGain(totalLoss, config.gainRatio)

      // Бонусы gain для нападающего-победителя (GDD 7.6: comeback + premium/VIP)
      gain = applyGainBonuses(gain, 'attacker', input, config)

      return {
        outcomeType: BattleOutcome.DefenderBreak,
        winnerSide: 'attacker',
        attackerWeightDelta: gain,
        defenderWeightDelta: -totalLoss,
        isBreak: true,
        breakSide: 'defender',
        figurineRarity: null, // Определяется CollectionService
        fleeSucceeded: null,
      }
    }

    // Защитник проиграл без разбивания
    const loss = calcLoss(input.defenderWeight, config.lossPct, config.minWeight)
    let gain = calcGain(loss, config.gainRatio)

    // Бонусы gain для нападающего-победителя (GDD 7.6: comeback + premium/VIP)
    gain = applyGainBonuses(gain, 'attacker', input, config)

    return {
      outcomeType: BattleOutcome.DefenderLose,
      winnerSide: 'attacker',
      attackerWeightDelta: gain,
      defenderWeightDelta: -loss,
      isBreak: false,
      breakSide: null,
      figurineRarity: null,
      fleeSucceeded: null,
    }
  }

  // Защитник победил — нападающий проиграл
  const attackerBreaks = checkBreak(input.attackerLeague, input.attackerAction)

  if (attackerBreaks) {
    // Нападающий разбит: масса сбрасывается до minWeight
    const totalLoss = input.attackerWeight - config.minWeight
    let gain = calcGain(totalLoss, config.gainRatio)

    // Бонусы gain для защитника-победителя (GDD 7.6: comeback + premium/VIP)
    gain = applyGainBonuses(gain, 'defender', input, config)

    return {
      outcomeType: BattleOutcome.AttackerBreak,
      winnerSide: 'defender',
      attackerWeightDelta: -totalLoss,
      defenderWeightDelta: gain,
      isBreak: true,
      breakSide: 'attacker',
      figurineRarity: null, // Определяется CollectionService
      fleeSucceeded: null,
    }
  }

  // Нападающий проиграл без разбивания
  const loss = calcLoss(input.attackerWeight, config.lossPct, config.minWeight)
  let gain = calcGain(loss, config.gainRatio)

  // Бонусы gain для защитника-победителя (GDD 7.6: comeback + premium/VIP)
  gain = applyGainBonuses(gain, 'defender', input, config)

  return {
    outcomeType: BattleOutcome.AttackerLose,
    winnerSide: 'defender',
    attackerWeightDelta: -loss,
    defenderWeightDelta: gain,
    isBreak: false,
    breakSide: null,
    figurineRarity: null,
    fleeSucceeded: null,
  }
}

// ---------------------------------------------------------------------------
// Проверка разбивания (GDD 7.5)
// ---------------------------------------------------------------------------

/**
 * Проверяет условия разбивания проигравшего:
 * 1. Выбрал attack (не defend и не flee)
 * 2. Находится в Лиге сюрпризов
 * 3. Проиграл бой (вызывается только для проигравшего)
 */
function checkBreak(league: League, action: Action): boolean {
  return league === League.Surprise && action === Action.Attack
}
