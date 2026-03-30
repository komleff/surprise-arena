// ============================================================================
// ConfigLoader — загрузка и маппинг balance.json → RuntimeConfig
// Считывает плоскую структуру конфига и преобразует в типизированный RuntimeConfig
// ============================================================================

import * as fs from 'fs'
import * as path from 'path'
import type {
  RuntimeConfig,
  RaidCostTier,
  HourlyShardTier,
  RarityPositionTier,
  ShopConfig,
} from '@surprise-arena/shared'

// ---------------------------------------------------------------------------
// Путь к конфигу
// ---------------------------------------------------------------------------

/** Путь к balance.json относительно корня проекта */
const CONFIG_PATH = path.resolve(__dirname, '../../../config/balance.json')

// ---------------------------------------------------------------------------
// Загрузка и маппинг
// ---------------------------------------------------------------------------

/**
 * Загрузить balance.json и преобразовать в RuntimeConfig.
 * Считывает файл синхронно — вызывается один раз при старте сервера.
 */
export function loadConfig(): RuntimeConfig {
  const raw = fs.readFileSync(CONFIG_PATH, 'utf-8')
  const json = JSON.parse(raw)

  // --- leagues ---
  const leagues = {
    surpriseEnterThreshold: json.leagues.surpriseEnterThreshold as number,
    surpriseExitThreshold: json.leagues.surpriseExitThreshold as number,
    minWeight: json.leagues.minWeight as number,
    startWeight: json.leagues.startWeight as number,
  }

  // --- battle (combat + winChanceFormula + fleeFormula + timeouts) ---
  const battle = {
    minChance: json.winChanceFormula.minChance as number,
    k: json.winChanceFormula.k as number,
    actionShiftAA: json.winChanceFormula.actionShiftAA as number,
    actionShiftAD: json.winChanceFormula.actionShiftAD as number,
    lossPct: json.combat.lossPct as number,
    gainRatio: json.combat.gainRatio as number,
    fleeTaxPct: json.combat.fleeTaxPct as number,
    defendHoldGainPct: json.combat.defendHoldGainPct as number,
    baseFlee: json.fleeFormula.baseFlee as number,
    fleeWeightFactor: json.fleeFormula.fleeWeightFactor as number,
    attackerChoiceTimeout: json.timeouts.attackerChoiceTimeoutSeconds as number,
    responseTimeout: json.timeouts.responseTimeoutSeconds as number,
  }

  // --- economy (tickets + rewardedAds + hunt.huntCost) ---
  const economy = {
    maxTickets: json.tickets.maxTickets as number,
    startTickets: json.tickets.startTickets as number,
    ticketRegenMinutes: json.tickets.ticketRegenMinutes as number,
    huntCost: json.hunt.huntCost as number,
    maxRewardedAdsPerDay: json.rewardedAds.maxRewardedAdsPerDay as number,
  }

  // --- matchmaking (hunt + bots + timeouts) ---
  const matchmaking = {
    matchNarrowRange: json.hunt.matchNarrowRange as number,
    matchWideRange: json.hunt.matchWideRange as number,
    matchNarrowTimeout: json.timeouts.matchNarrowTimeoutSeconds as number,
    matchTotalTimeout: json.timeouts.matchTotalTimeoutSeconds as number,
    minActivePlayers: json.bots.minActivePlayers as number,
    maxBotsRatio: json.bots.maxBotsRatio as number,
    botLifetimeHours: [
      json.bots.botLifetimeHoursMin as number,
      json.bots.botLifetimeHoursMax as number,
    ] as [number, number],
    botMassRange: json.bots.botMassRange as number,
    botAction: json.bots.botAction as string,
    minTargetWeight: (json.hunt.minTargetWeight as number) ?? 150,
  }

  // --- shelter (hide + leaderboard.newLeaderShieldHours) ---
  const shelter = {
    hideStepHours: json.hide.hideStepHours as number,
    hideStepCost: json.hide.hideStepCost as number,
    maxHideDuration: json.hide.maxHideDurationHours as number,
    hideCooldownHours: json.hide.hideCooldownHours as number,
    newLeaderShieldHours: json.leaderboard.newLeaderShieldHours as number,
  }

  // --- comeback ---
  const comeback = {
    comebackFights: json.comeback.comebackFights as number,
    comebackGainBonus: json.comeback.comebackGainBonus as number,
    comebackTimeout: json.comeback.comebackTimeoutMinutes as number,
    comebackInSurpriseLeague: (json.comeback.comebackInSurpriseLeague as boolean) ?? true,
  }

  // --- leaderboard ---
  const leaderboard = {
    leaderboardInactivityHours: json.leaderboard.leaderboardInactivityHours as number,
    battleLogMaxEntries: json.battleLog.battleLogMaxEntries as number,
  }

  // --- raid (конвертация плоских полей в RaidCostTier[]) ---
  const raidCostTiers: RaidCostTier[] = [
    { maxPosition: 10, cost: json.raid.raidCostTop10 as number },
    { maxPosition: 50, cost: json.raid.raidCostTop11_50 as number },
    { maxPosition: 100, cost: json.raid.raidCostTop51_100 as number },
    { maxPosition: Infinity, cost: json.raid.raidCostRest as number },
  ]
  const raid = {
    minRaidWeight: json.raid.minRaidWeight as number,
    raidPairCooldownMinutes: json.raid.raidPairCooldownMinutes as number,
    raidCostTiers,
  }

  // --- prizes (конвертация массива призов в PrizesConfig) ---
  // Первые 3 позиции — премиум (type === 'premium'), остальные — осколки
  const premiumPrizes = (json.hourlyPrize.prizes as Array<{ positionFrom: number; positionTo: number; type: string; amount: number }>)
    .filter((p) => p.type === 'premium')
  const shardPrizes = (json.hourlyPrize.prizes as Array<{ positionFrom: number; positionTo: number; type: string; amount: number }>)
    .filter((p) => p.type === 'shards')

  // Поля unit и positionFrom из balance.json намеренно не маппятся:
  // - unit (в hourlyPrize.prizes) — информационное поле ('minutes'), используется
  //   только для документации в JSON. HourlyShardTier содержит только maxPosition и shards.
  // - positionFrom (в breakRarity) — не нужен для RarityPositionTier, т.к. пороги
  //   обрабатываются последовательно: берётся первый tier, где позиция <= maxPosition.
  //   positionFrom гарантируется структурой массива (каждый следующий tier начинается
  //   после maxPosition предыдущего).
  const hourlyShardTiers: HourlyShardTier[] = shardPrizes.map((p) => ({
    maxPosition: p.positionTo,
    shards: p.amount,
  }))

  const prizes = {
    hourlyPrizeInterval: json.hourlyPrize.hourlyPrizeIntervalMinutes as number,
    hourlyPremiumPrize_1: premiumPrizes.find((p) => p.positionFrom === 1)?.amount ?? 0,
    hourlyPremiumPrize_2: premiumPrizes.find((p) => p.positionFrom === 2)?.amount ?? 0,
    hourlyPremiumPrize_3: premiumPrizes.find((p) => p.positionFrom === 3)?.amount ?? 0,
    hourlyShardTiers,
    premiumStackMode: json.hourlyPrize.premiumStackMode as string,
  }

  // --- collection (figurines + breakRarity → RarityPositionTier[]) ---
  const rarityPositionTiers: RarityPositionTier[] = (json.breakRarity as Array<{ positionFrom: number; positionTo: number | null; rarity: string }>)
    .map((tier) => ({
      maxPosition: tier.positionTo ?? Infinity,
      rarity: tier.rarity,
    }))

  const collection = {
    rarityCount: json.figurines.figurinesPerSeason as number,
    figurinesPerRarity: json.figurines.figurineDesignsPerRarity as number,
    rarityUpChanceBase: json.figurines.upgradeChanceBase as number,
    rarityUpChancePremium: json.figurines.upgradeChancePremium as number,
    rarityUpChanceVip: json.figurines.upgradeChanceVIP as number,
    rarityPositionTiers,
  }

  // --- shop (магазин: пакеты осколков, билетов, сброс укрытия) ---
  const shop: ShopConfig = {
    shardPackages: (json.shop.shardPackages as Array<{ skuId: string; priceYans: number; shards: number }>)
      .map((p) => ({
        skuId: p.skuId,
        priceYans: p.priceYans,
        shards: p.shards,
      })),
    vipPackages: (json.shop.vipPackages as Array<{ skuId: string; priceYans: number; durationHours: number }>)
      .map((p) => ({
        skuId: p.skuId,
        priceYans: p.priceYans,
        durationHours: p.durationHours,
      })),
    ticketPackages: (json.shop.ticketPackages as Array<{ skuId: string; tickets: number; priceShards: number }>)
      .map((p) => ({
        skuId: p.skuId,
        tickets: p.tickets,
        priceShards: p.priceShards,
      })),
    hideResetPriceShards: json.shop.hideResetPriceShards as number,
  }

  // --- premium (Premium/VIP бонусы к gain) ---
  const premium = {
    premiumGainBonus: json.premium.premiumGainBonus as number,
    vipGainBonus: json.premium.vipGainBonus as number,
  }

  return {
    leagues,
    battle,
    economy,
    matchmaking,
    shelter,
    comeback,
    leaderboard,
    raid,
    prizes,
    collection,
    shop,
    premium,
  }
}

// ---------------------------------------------------------------------------
// Синглтон — загружается при импорте модуля
// ---------------------------------------------------------------------------

/** Конфигурация баланса (синглтон, загружается при старте сервера) */
export const runtimeConfig: RuntimeConfig = loadConfig()
