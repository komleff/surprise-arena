// RewardedAdService — обработка наград за просмотр рекламного видео (GDD 9.6)
// Проверка дневного лимита, начисление награды по типу

import { eggProfileService } from './EggProfileService'
import { ticketWalletService } from './TicketWalletService'
import { runtimeConfig } from '../../config/ConfigLoader'

/** Допустимые типы наград за рекламу */
export type RewardType = 'ticket' | 'mass_restore' | 'loss_reduce'

/** Результат попытки получить награду */
export interface RewardClaimResult {
  success: boolean
  error?: string
}

export class RewardedAdService {
  /**
   * Обработать награду за просмотр рекламы.
   * Сначала применяет награду, затем инкрементирует счётчик.
   * Если награда не применилась — счётчик не увеличивается.
   *
   * @param profileId  — ID профиля игрока
   * @param rewardType — тип награды (ticket / mass_restore / loss_reduce)
   * @param maxPerDay  — максимальное количество просмотров в день
   * @returns результат: success + опциональная ошибка
   */
  async claimReward(
    profileId: string,
    rewardType: RewardType,
    maxPerDay: number,
  ): Promise<RewardClaimResult> {
    const profile = await eggProfileService.getById(profileId)
    if (!profile) {
      return { success: false, error: 'profile_not_found' }
    }

    // Предварительная проверка дневного лимита (без инкремента)
    const today = new Date().toISOString().split('T')[0]
    const claimsToday = profile.rewardedResetDate === today
      ? profile.rewardedClaimsToday
      : 0
    if (claimsToday >= maxPerDay) {
      return { success: false, error: 'daily_limit' }
    }

    // Применяем награду по типу
    switch (rewardType) {
      case 'ticket': {
        await ticketWalletService.addTickets(profileId, 1)
        break
      }

      case 'mass_restore': {
        // Упрощённая версия: добавляем фиксированное количество граммов
        // Полноценное восстановление 50% последней потери — в Phase 1
        const massRestoreGrams = runtimeConfig.leagues.minWeight
        const leagueThresholds = {
          surpriseEnterThreshold: runtimeConfig.leagues.surpriseEnterThreshold,
          surpriseExitThreshold: runtimeConfig.leagues.surpriseExitThreshold,
          minWeight: runtimeConfig.leagues.minWeight,
        }
        await eggProfileService.updateWeight(
          profileId,
          profile.weight + massRestoreGrams,
          leagueThresholds,
        )
        break
      }

      case 'loss_reduce': {
        // No-op: применяется во время боя, не после просмотра рекламы
        break
      }
    }

    // Награда применена — атомарно инкрементируем дневной счётчик
    const incremented = await eggProfileService.checkAndIncrementRewardedClaims(
      profileId,
      maxPerDay,
    )

    if (!incremented) {
      // Гонка: между проверкой и инкрементом лимит был исчерпан другим запросом
      return { success: false, error: 'daily_limit' }
    }

    return { success: true }
  }
}

export const rewardedAdService = new RewardedAdService()
