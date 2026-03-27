// ============================================================================
// Barrel-экспорт shared-пакета — Арена Сюрпризов
// ============================================================================

export {
  League,
  Action,
  BattleOutcome,
  DuelPhase,
  JournalEntryType,
  Rarity,
  DuelMode,
  Platform,
} from './enums';

export type {
  LeagueConfig,
  BattleConfig,
  EconomyConfig,
  MatchmakingConfig,
  ShelterConfig,
  ComebackConfig,
  LeaderboardConfig,
  RaidConfig,
  RaidCostTier,
  PrizesConfig,
  HourlyShardTier,
  CollectionConfig,
  RarityPositionTier,
  ShopConfig,
  RuntimeConfig,
} from './config';

export type {
  ShardPackage as ShardPackageConfig,
  TicketPackage as TicketPackageConfig,
} from './config';

export {
  calcWinChance,
  calcFleeSuccess,
  calcLoss,
  calcGain,
  calcFleeTax,
  calcDefendHold,
  getRiskHint,
  getRewardHint,
} from './formula';

export type { RiskHint, RewardHint } from './formula';

export type {
  BootstrapProfile,
  BootstrapTickets,
  BootstrapShards,
  BootstrapComeback,
  BootstrapHourlyPrize,
  BootstrapResponse,
  LeaderboardEntry,
  ProfilePublic,
  JournalEntry,
  CollectionItem,
  ShardPackage,
  TicketPackage,
  VipPackage,
  ShopCatalog,
  DuelParticipantSnapshot,
  FigurineDropInfo,
  DuelSnapshot,
  HuntTargetInfo,
  HuntStartResponse,
  RaidTargetInfo,
  RaidStartResponse,
  ApiError,
} from './contracts';

export { DUEL_MSG } from './duel';

export type {
  DuelMsg_AttackerChoice,
  DuelMsg_DefenderChoice,
  DuelMsg_DefenderConnect,
  DuelMsg_Skip,
  DuelMsg_PhaseChange,
  DuelMsg_TargetInfo,
  DuelMsg_AttackerChosen,
  DuelMsg_DefenderChosen,
  DuelMsg_Result,
  DuelMsg_Error,
  DuelMsg_AutoAction,
} from './duel';

export type {
  HourlyPrizeEntry,
  HourlyPrizeResult,
} from './prizes';

export {
  getHourlyPrize,
  getBaseRarity,
  tryUpgradeRarity,
} from './prizes';
