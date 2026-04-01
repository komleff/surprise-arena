// HomeAggregateService — агрегатор главного экрана (Architecture FR-21)
// Единый запрос, возвращающий всё необходимое для bootstrap-экрана

import type { BootstrapResponse } from '@surprise-arena/shared'

/** Типизированная ошибка для случаев «не найден» */
export class NotFoundError extends Error {
  constructor(msg: string) {
    super(msg)
    this.name = 'NotFoundError'
  }
}
import { eggProfileService } from './EggProfileService'
import { ticketWalletService } from './TicketWalletService'
import { shardWalletService } from './ShardWalletService'
import { premiumService } from './PremiumService'
import { leaderboardService } from './LeaderboardService'
import { hourlyPrizeService } from './HourlyPrizeService'
import { runtimeConfig } from '../../config/ConfigLoader'

export class HomeAggregateService {
  // ---------------------------------------------------------------------------
  // Главный метод
  // ---------------------------------------------------------------------------

  /**
   * Собрать все данные для главного экрана.
   * Вызывает lazy evaluation для билетов, скрытия и щита.
   */
  async getHomeData(profileId: string): Promise<BootstrapResponse> {
    // Параллельно загружаем независимые данные
    const [profile, tickets, shardBalance, premiumStatus, position, surprisePosition] =
      await Promise.all([
        eggProfileService.getById(profileId),
        ticketWalletService.getTickets(profileId),
        shardWalletService.getBalance(profileId),
        premiumService.getStatus(profileId),
        leaderboardService.getPosition(profileId),
        leaderboardService.getSurprisePosition(profileId),
      ])

    if (!profile) {
      throw new NotFoundError(`Профиль ${profileId} не найден`)
    }


    // Количество непрочитанных записей в журнале
    const unreadJournalCount = await this.getUnreadJournalCount(profileId)

    // Comeback buff — lazy evaluation
    const comebackActive = eggProfileService.isComebackActive(profile)

    // Ожидаемый приз на основе позиции в Surprise (или общей если не в Surprise)
    const prizePosition = surprisePosition ?? position
    const expectedPrize = prizePosition
      ? hourlyPrizeService.getExpectedPrizeDescription(prizePosition)
      : null

    return {
      profile: {
        id: profile.id,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl ?? undefined,
        weight: profile.weight,
        league: profile.league,
        isHidden: eggProfileService.isHidden(profile),
        hideUntil: profile.hideUntil && new Date() < profile.hideUntil
          ? profile.hideUntil.toISOString()
          : undefined,
        isShielded: eggProfileService.isShielded(profile),
        shieldUntil: profile.shieldUntil && new Date() < profile.shieldUntil
          ? profile.shieldUntil.toISOString()
          : undefined,
        isPremium: premiumStatus.isPremium,
        isVip: premiumStatus.isVip,
      },
      tickets: {
        count: tickets.count,
        maxTickets: tickets.maxTickets,
        nextRegenAt: tickets.nextRegenAt,
      },
      shards: {
        balance: shardBalance,
      },
      comeback: comebackActive
        ? {
            active: true,
            winsLeft: profile.comebackWinsLeft ?? undefined,
            multiplier: profile.comebackMultiplier ?? undefined,
            expiresAt: profile.comebackUntil
              ? profile.comebackUntil.toISOString()
              : undefined,
          }
        : null,
      unreadJournalCount,
      rewardedAds: {
        claimsToday: (() => {
          const today = new Date().toISOString().split('T')[0]
          const raw = profile.rewardedResetDate
          // pg может вернуть Date или string для DATE — нормализуем
          const resetDate = raw && typeof raw === 'object' && 'toISOString' in (raw as object)
            ? (raw as unknown as Date).toISOString().split('T')[0]
            : String(raw ?? '')
          return resetDate === today ? (profile.rewardedClaimsToday ?? 0) : 0
        })(),
        maxPerDay: runtimeConfig.economy.maxRewardedAdsPerDay,
      },
      hourlyPrize: {
        nextAt: hourlyPrizeService.getNextPrizeTime(),
        myPosition: surprisePosition ?? position,
        expectedPrize,
      },
    }
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  /**
   * Количество непрочитанных записей в журнале.
   * Прямой запрос — BattleLogService может ещё не существовать.
   */
  private async getUnreadJournalCount(profileId: string): Promise<number> {
    // Ленивый импорт для избежания циклических зависимостей
    try {
      const { battleLogService } = await import('./BattleLogService')
      return battleLogService.getUnreadCount(profileId)
    } catch {
      // BattleLogService ещё не создан — fallback на прямой запрос
      const { getPostgresPool } = await import('../../db/pool')
      const pool = getPostgresPool()
      const { rows } = await pool.query(
        `SELECT COUNT(*)::int AS cnt
         FROM surprise_battle_log
         WHERE profile_id = $1 AND is_read = false`,
        [profileId],
      )
      return rows.length > 0 ? (rows[0].cnt as number) : 0
    }
  }
}

export const homeAggregateService = new HomeAggregateService()
