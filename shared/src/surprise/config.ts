// ============================================================================
// RuntimeConfig — интерфейс конфигурации баланса
// Перезагружается без пересборки (NFR-07)
// ============================================================================

// ---------------------------------------------------------------------------
// Секции конфигурации
// ---------------------------------------------------------------------------

/** Пороги лиг и стартовая масса */
export interface LeagueConfig {
  /** Порог входа в Лигу сюрпризов (г) */
  surpriseEnterThreshold: number;
  /** Порог выхода из Лиги сюрпризов / порог удержания при defend (г) */
  surpriseExitThreshold: number;
  /** Стартовая и минимальная масса (г) */
  minWeight: number;
  /** Начальная масса при создании профиля (г) */
  startWeight: number;
}

/** Параметры боевой формулы */
export interface BattleConfig {
  /** Минимальный шанс победы (нижняя граница сигмоиды) */
  minChance: number;
  /** Крутизна кривой сигмоиды */
  k: number;
  /** Сдвиг: attack vs attack */
  actionShiftAA: number;
  /** Сдвиг: attack vs defend (отрицательный — бонус защитнику) */
  actionShiftAD: number;
  /** Номинальная боевая потеря (доля массы проигравшего) */
  lossPct: number;
  /** Доля фактической потери, уходящая победителю */
  gainRatio: number;
  /** Налог за побег (доля массы) */
  fleeTaxPct: number;
  /** Получение при успешной защите (доля массы; 0.00 — осознанное решение) */
  defendHoldGainPct: number;
  /** Базовый шанс успешного побега (flee vs attack) */
  baseFlee: number;
  /** Коэффициент влияния разницы масс на побег */
  fleeWeightFactor: number;
  /** Таймаут выбора нападающего (сек) */
  attackerChoiceTimeout: number;
  /** Таймаут ответа защищающегося (сек) */
  responseTimeout: number;
}

/** Билетная экономика */
export interface EconomyConfig {
  /** Максимальный запас билетов (восполнение останавливается) */
  maxTickets: number;
  /** Стартовый набор билетов */
  startTickets: number;
  /** Период восполнения одного билета (мин) */
  ticketRegenMinutes: number;
  /** Стоимость охоты (билеты) */
  huntCost: number;
  /** Лимит рекламных видео в сутки */
  maxRewardedAdsPerDay: number;
}

/** Параметры подбора соперников (охота) */
export interface MatchmakingConfig {
  /** Узкий диапазон массы (±, доля от массы игрока) */
  matchNarrowRange: number;
  /** Расширенный диапазон массы (±, доля от массы игрока) */
  matchWideRange: number;
  /** Время узкого поиска (сек) */
  matchNarrowTimeout: number;
  /** Полное время поиска (сек) */
  matchTotalTimeout: number;
  /** Минимум активных игроков перед включением ботов */
  minActivePlayers: number;
  /** Максимум ботов (доля от minActivePlayers) */
  maxBotsRatio: number;
  /** Диапазон времени жизни бота (час) — [min, max] */
  botLifetimeHours: [number, number];
  /** Диапазон массы бота (доля от массы игрока) */
  botMassRange: number;
  /** Действие бота в бою */
  botAction: string;
  /** Минимальная масса цели для подбора (г) */
  minTargetWeight: number;
}

/** Укрытие и щит лидера */
export interface ShelterConfig {
  /** Шаг укрытия (час) */
  hideStepHours: number;
  /** Стоимость одного шага (билеты) */
  hideStepCost: number;
  /** Максимальная длительность укрытия (час) */
  maxHideDuration: number;
  /** Перезарядка укрытия (час) */
  hideCooldownHours: number;
  /** Длительность щита нового лидера (час) */
  newLeaderShieldHours: number;
}

/** Усиление после разбивания */
export interface ComebackConfig {
  /** Количество побед с усилением */
  comebackFights: number;
  /** Бонус к получаемой массе (множитель: 1.0 = +100%) */
  comebackGainBonus: number;
  /** Время жизни усиления (мин) */
  comebackTimeout: number;
  /** Comeback работает в Лиге сюрпризов (по умолчанию true) */
  comebackInSurpriseLeague?: boolean;
}

/** Рейтинг и неактивность */
export interface LeaderboardConfig {
  /** Порог неактивности для исключения из рейтинга (час) */
  leaderboardInactivityHours: number;
  /** Максимальное количество записей в журнале боёв */
  battleLogMaxEntries: number;
}

/** Параметры рейда */
export interface RaidConfig {
  /** Минимальная масса для рейда (г) */
  minRaidWeight: number;
  /** Задержка между рейдами на одну цель (мин) */
  raidPairCooldownMinutes: number;
  /**
   * Стоимость рейда по позиции цели (билеты).
   * Пороги: [maxPos, cost][].
   * Пример: [[10, 5], [50, 4], [100, 3], [Infinity, 2]]
   */
  raidCostTiers: RaidCostTier[];
}

/** Порог стоимости рейда: позиции до maxPosition стоят cost билетов */
export interface RaidCostTier {
  /** Верхняя граница диапазона позиций (включительно) */
  maxPosition: number;
  /** Стоимость рейда (билеты) */
  cost: number;
}

/** Ежечасный приз */
export interface PrizesConfig {
  /** Период начисления призов (мин) */
  hourlyPrizeInterval: number;
  /** Премиум за 1-е место (мин) */
  hourlyPremiumPrize_1: number;
  /** Премиум за 2-е место (мин) */
  hourlyPremiumPrize_2: number;
  /** Премиум за 3-е место (мин) */
  hourlyPremiumPrize_3: number;
  /**
   * Осколки по позициям.
   * Пороги: [maxPos, shards][].
   * Пример: [[10, 5], [25, 4], [50, 3], [100, 2], [500, 1]]
   */
  hourlyShardTiers: HourlyShardTier[];
  /** Режим суммирования премиума: 'extend' (продлить) или 'replace' (заменить) */
  premiumStackMode: string;
}

/** Порог ежечасного приза: позиции до maxPosition получают shards Осколков */
export interface HourlyShardTier {
  /** Верхняя граница диапазона позиций (включительно) */
  maxPosition: number;
  /** Количество Осколков */
  shards: number;
}

/** Коллекция фигурок */
export interface CollectionConfig {
  /** Количество редкостей */
  rarityCount: number;
  /** Количество фигурок на одну редкость */
  figurinesPerRarity: number;
  /** Шанс повышения редкости: без премиума */
  rarityUpChanceBase: number;
  /** Шанс повышения редкости: с премиумом */
  rarityUpChancePremium: number;
  /** Шанс повышения редкости: с VIP */
  rarityUpChanceVip: number;
  /**
   * Пороги позиций для базовой редкости.
   * Пример: [[1, 'legendary'], [10, 'epic'], [50, 'rare'], [200, 'uncommon']]
   * Позиции свыше последнего порога → common.
   */
  rarityPositionTiers: RarityPositionTier[];
}

/** Порог редкости: позиции до maxPosition получают указанную редкость */
export interface RarityPositionTier {
  /** Верхняя граница диапазона позиций (включительно) */
  maxPosition: number;
  /** Базовая редкость для этого диапазона */
  rarity: string;
}

/** Пакет осколков в магазине */
export interface ShardPackage {
  /** SKU-идентификатор пакета */
  skuId: string;
  /** Цена в янах */
  priceYans: number;
  /** Количество осколков */
  shards: number;
}

/** Пакет билетов в магазине */
export interface TicketPackage {
  /** SKU-идентификатор пакета */
  skuId: string;
  /** Количество билетов */
  tickets: number;
  /** Цена в осколках */
  priceShards: number;
}

/** Пакет VIP в конфигурации баланса (серверный каталог) */
export interface VipPackageConfig {
  /** SKU-идентификатор пакета */
  skuId: string;
  /** Цена в янах */
  priceYans: number;
  /** Длительность VIP в часах */
  durationHours: number;
}

/** Конфигурация Premium/VIP бонусов */
export interface PremiumConfig {
  /** Бонус к gain для Premium (0.5 = +50%, итого ×1.5) — только в Лиге роста */
  premiumGainBonus: number;
  /** Бонус к gain для VIP (0.5 = +50%, итого ×1.5) — во всех боях */
  vipGainBonus: number;
}

/** Конфигурация магазина */
export interface ShopConfig {
  /** Доступные пакеты осколков */
  shardPackages: ShardPackage[];
  /** Доступные пакеты VIP */
  vipPackages: VipPackageConfig[];
  /** Доступные пакеты билетов */
  ticketPackages: TicketPackage[];
  /** Стоимость сброса кулдауна укрытия (осколки) */
  hideResetPriceShards: number;
}

// ---------------------------------------------------------------------------
// Корневой интерфейс
// ---------------------------------------------------------------------------

/**
 * Полная конфигурация баланса игры.
 * Загружается из balance.json и может перезагружаться без пересборки.
 */
export interface RuntimeConfig {
  /** Пороги лиг и масса */
  leagues: LeagueConfig;
  /** Боевая формула */
  battle: BattleConfig;
  /** Билеты, стартовые значения */
  economy: EconomyConfig;
  /** Подбор соперников */
  matchmaking: MatchmakingConfig;
  /** Укрытие и щит */
  shelter: ShelterConfig;
  /** Усиление после разбивания */
  comeback: ComebackConfig;
  /** Рейтинг */
  leaderboard: LeaderboardConfig;
  /** Рейд */
  raid: RaidConfig;
  /** Ежечасный приз */
  prizes: PrizesConfig;
  /** Коллекция фигурок */
  collection: CollectionConfig;
  /** Магазин */
  shop: ShopConfig;
  /** Premium/VIP бонусы */
  premium: PremiumConfig;
}
