// ============================================================================
// DTO — контракты REST API для Арены Сюрпризов
// Все интерфейсы соответствуют маршрутам из архитектуры (раздел 5.1)
// ============================================================================

import type { League, JournalEntryType, Rarity, DuelMode, BattleOutcome, Action } from './enums';

// ---------------------------------------------------------------------------
// GET /api/v1/surprise/bootstrap — агрегат главного экрана
// ---------------------------------------------------------------------------

/** Профиль яйца в ответе bootstrap */
export interface BootstrapProfile {
  /** Внутренний идентификатор */
  id: string;
  /** Отображаемое имя */
  displayName: string;
  /** URL аватара (может отсутствовать) */
  avatarUrl?: string;
  /** Текущая масса (г) */
  weight: number;
  /** Текущая лига */
  league: League;
  /** Игрок в укрытии */
  isHidden: boolean;
  /** Время окончания укрытия (ISO 8601), undefined если укрытия нет */
  hideUntil?: string;
  /** Щит лидера активен */
  isShielded: boolean;
  /** Время окончания щита лидера (ISO 8601), undefined если щита нет */
  shieldUntil?: string;
  /** Обычный премиум активен */
  isPremium: boolean;
  /** VIP-статус активен */
  isVip: boolean;
}

/** Состояние билетов */
export interface BootstrapTickets {
  /** Текущее количество */
  count: number;
  /** Максимальный запас (восполнение останавливается) */
  maxTickets: number;
  /** Время следующего восполнения (ISO 8601), null если запас полон */
  nextRegenAt: string | null;
}

/** Баланс Осколков */
export interface BootstrapShards {
  /** Текущий баланс */
  balance: number;
}

/** Бафф усиления после разбивания */
export interface BootstrapComeback {
  /** Бафф активен */
  active: boolean;
  /** Оставшиеся победы с усилением */
  winsLeft?: number;
  /** Множитель награды */
  multiplier?: number;
  /** Время окончания (ISO 8601) */
  expiresAt?: string;
}

/** Информация о ежечасном призе */
export interface BootstrapHourlyPrize {
  /** Время следующего розыгрыша (ISO 8601) */
  nextAt: string;
  /** Текущая позиция игрока в рейтинге (null если не в рейтинге) */
  myPosition: number | null;
  /** Ожидаемый приз (текстовое описание), null если не участвует */
  expectedPrize: string | null;
}

/** Ответ GET /api/v1/surprise/bootstrap */
export interface BootstrapResponse {
  /** Профиль яйца */
  profile: BootstrapProfile;
  /** Состояние билетов */
  tickets: BootstrapTickets;
  /** Баланс Осколков */
  shards: BootstrapShards;
  /** Бафф усиления (null если не активен) */
  comeback: BootstrapComeback | null;
  /** Количество непрочитанных записей в журнале */
  unreadJournalCount: number;
  /** Рекламные видео: счётчик за день */
  rewardedAds?: {
    claimsToday: number;
    maxPerDay: number;
  };
  /** Ежечасный приз */
  hourlyPrize: BootstrapHourlyPrize;
  /** Балансные параметры для клиентских подсказок */
  balanceHints?: {
    surpriseExitThreshold: number;
    lossPct: number;
    gainRatio: number;
    minWeight: number;
    premiumGainBonus: number;
    vipGainBonus: number;
  };
}

// ---------------------------------------------------------------------------
// GET /api/v1/surprise/leaderboard
// ---------------------------------------------------------------------------

/** Запись в рейтинге */
export interface LeaderboardEntry {
  /** Позиция в рейтинге */
  position: number;
  /** Идентификатор профиля */
  profileId: string;
  /** Отображаемое имя */
  displayName: string;
  /** URL аватара */
  avatarUrl?: string;
  /** Текущая масса (г) */
  weight: number;
  /** Текущая лига */
  league: League;
  /** Стоимость рейда на этого игрока (билеты) */
  raidCost: number;
  /** В укрытии (hide_until > NOW()) — рейд недоступен */
  isHidden?: boolean;
  /** Под щитом лидера (shield_until > NOW()) — рейд недоступен */
  isShielded?: boolean;
  /** Это сам запрашивающий игрок */
  isSelf?: boolean;
  /** Рейд на перезарядке (per-pair cooldown) */
  hasCooldown?: boolean;
}

// ---------------------------------------------------------------------------
// GET /api/v1/surprise/profile/:id
// ---------------------------------------------------------------------------

/** Публичный профиль игрока */
export interface ProfilePublic {
  /** Идентификатор профиля */
  id: string;
  /** Отображаемое имя */
  displayName: string;
  /** URL аватара */
  avatarUrl?: string;
  /** Текущая масса (г) */
  weight: number;
  /** Текущая лига */
  league: League;
  /** Позиция в рейтинге */
  position: number;
  /** Общее количество фигурок */
  figurineCount: number;
  /** Количество уникальных фигурок */
  uniqueFigurineCount: number;
  /** Стоимость рейда (билеты) */
  raidCost: number;
  /** Можно ли атаковать (не в укрытии, нет щита, не свой профиль) */
  canRaid: boolean;
}

// ---------------------------------------------------------------------------
// GET /api/v1/surprise/journal
// ---------------------------------------------------------------------------

/** Запись в журнале боёв */
export interface JournalEntry {
  /** Идентификатор записи */
  id: string;
  /** Тип события */
  entryType: JournalEntryType;
  /** Идентификатор боя (для боевых записей) */
  duelId?: string;
  /** Идентификатор противника */
  opponentId?: string;
  /** Имя противника (снимок) */
  opponentName?: string;
  /** Изменение массы */
  weightDelta?: number;
  /** Дополнительные данные (фигурка, приз и т.д.) */
  meta?: Record<string, unknown>;
  /** Прочитано */
  isRead: boolean;
  /** Доступен ответный рейд */
  canRevenge: boolean;
  /** Время создания (ISO 8601) */
  createdAt: string;
}

// ---------------------------------------------------------------------------
// GET /api/v1/surprise/collection
// ---------------------------------------------------------------------------

/** Фигурка в коллекции */
export interface CollectionItem {
  /** Идентификатор экземпляра */
  id: string;
  /** Идентификатор фигурки */
  figurineId: string;
  /** Редкость */
  rarity: Rarity;
  /** Дубликат */
  isDuplicate: boolean;
  /** Время получения (ISO 8601) */
  obtainedAt: string;
}

// ---------------------------------------------------------------------------
// GET /api/v1/surprise/shop/catalog
// ---------------------------------------------------------------------------

/** Пакет Осколков за платформенную валюту */
export interface ShardPackage {
  /** Идентификатор товара */
  skuId: string;
  /** Цена в платформенной валюте */
  price: number;
  /** Количество Осколков */
  shards: number;
  /** Валюта платформы */
  currency: string;
}

/** Пакет билетов за Осколки */
export interface TicketPackage {
  /** Идентификатор товара */
  skuId: string;
  /** Количество билетов */
  tickets: number;
  /** Стоимость в Осколках */
  priceShards: number;
}

/** VIP-пакет за платформенную валюту */
export interface VipPackage {
  /** Идентификатор товара */
  skuId: string;
  /** Длительность VIP (часы) */
  durationHours: number;
  /** Цена в платформенной валюте */
  price: number;
  /** Валюта платформы */
  currency: string;
}

/** Каталог магазина */
export interface ShopCatalog {
  /** Пакеты Осколков за платформенную валюту */
  shardPackages: ShardPackage[];
  /** Пакеты билетов за Осколки */
  ticketPackages: TicketPackage[];
  /** Стоимость сброса перезарядки укрытия (Осколки) */
  hideResetPriceShards: number;
  /** VIP-пакеты за платформенную валюту */
  vipPackages: VipPackage[];
}

// ---------------------------------------------------------------------------
// Снимок результата боя (экран результата)
// ---------------------------------------------------------------------------

/** Участник боя в снимке результата */
export interface DuelParticipantSnapshot {
  /** Идентификатор профиля */
  id: string;
  /** Отображаемое имя */
  displayName: string;
  /** Масса на момент боя (г) */
  weight: number;
  /** Изменение массы */
  weightDelta: number;
  /** Выбранное действие */
  action: Action;
}

/** Выпавшая фигурка при разбивании */
export interface FigurineDropInfo {
  /** Идентификатор фигурки */
  figurineId: string;
  /** Редкость */
  rarity: Rarity;
}

/** Снимок боя для экрана результата */
export interface DuelSnapshot {
  /** Идентификатор боя */
  duelId: string;
  /** Режим боя */
  mode: DuelMode;
  /** Тип исхода */
  outcomeType: BattleOutcome;
  /** Данные нападающего */
  attacker: DuelParticipantSnapshot;
  /** Данные защищающегося */
  defender: DuelParticipantSnapshot;
  /** Было ли разбивание */
  isBreak: boolean;
  /** Выпавшая фигурка (null если не было разбивания) */
  figurine: FigurineDropInfo | null;
  /** Время боя (ISO 8601) */
  createdAt: string;
}

// ---------------------------------------------------------------------------
// POST /api/v1/surprise/hunt/start
// ---------------------------------------------------------------------------

/** Данные цели при охоте */
export interface HuntTargetInfo {
  /** Идентификатор профиля (отсутствует для ботов) */
  id?: string;
  /** Отображаемое имя */
  displayName: string;
  /** Масса (г) */
  weight: number;
  /** Лига */
  league: League;
  /** Цель — бот */
  isBot: boolean;
}

/** Ответ POST /api/v1/surprise/hunt/start */
export interface HuntStartResponse {
  /** Идентификатор боя */
  duelId: string;
  /** Одноразовый токен для подключения к комнате */
  joinToken: string;
  /** Данные цели */
  target: HuntTargetInfo;
}

// ---------------------------------------------------------------------------
// POST /api/v1/surprise/raid/start
// ---------------------------------------------------------------------------

/** Данные цели при рейде */
export interface RaidTargetInfo {
  /** Идентификатор профиля */
  id: string;
  /** Отображаемое имя */
  displayName: string;
  /** Масса (г) */
  weight: number;
  /** Лига */
  league: League;
}

/** Ответ POST /api/v1/surprise/raid/start */
export interface RaidStartResponse {
  /** Идентификатор боя */
  duelId: string;
  /** Одноразовый токен для подключения к комнате */
  joinToken: string;
  /** Данные цели */
  target: RaidTargetInfo;
}

// ---------------------------------------------------------------------------
// POST /api/v1/surprise/revenge/start
// ---------------------------------------------------------------------------

/** Ответ POST /api/v1/surprise/revenge/start */
export interface RevengeStartResponse {
  /** Идентификатор боя */
  duelId: string;
  /** Одноразовый токен для подключения к комнате */
  joinToken: string;
  /** Данные цели */
  target: RaidTargetInfo;
  /** Стоимость рейда (билеты) */
  raidCost: number;
}

// ---------------------------------------------------------------------------
// Ошибка API
// ---------------------------------------------------------------------------

/** Стандартный формат ошибки API */
export interface ApiError {
  /** Код ошибки */
  error: string;
  /** Человекочитаемое описание */
  message: string;
  /** Дополнительные данные */
  details?: Record<string, unknown>;
}
