// RewardedAdService — обработка наград за просмотр рекламного видео (GDD 9.6)
// Проверка дневного лимита, начисление награды по типу

import { eggProfileService } from './EggProfileService'
import { ticketWalletService } from './TicketWalletService'

/** Допустимые типы наград за рекламу */
export type RewardType = 'ticket' | 'mass_restore' | 'loss_reduce'

/** Результат попытки получить награду */
export interface RewardClaimResult {
  success: boolean
  error?: string
}

/** Конфигурация восстановления массы (упрощённый вариант до Phase 1) */
const MASS_RESTORE_GRAMS = 50

/** Пороги лиг (упрощённый вариант до подключения ConfigLoader) */
const LEAGUE_THRESHOLDS = {
  surpriseEnterThreshold: 500,
  surpriseExitThreshold: 300,
  minWeight: 100,
} as const

export class RewardedAdService {
  /**
   * Обработать награду за просмотр рекламы.
   * Проверяет дневной лимит, применяет награду по типу.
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
    // Проверяем и инкрементируем дневной счётчик
    const incremented = await eggProfileService.checkAndIncrementRewardedClaims(
      profileId,
      maxPerDay,
    )

    if (!incremented) {
      return { success: false, error: 'daily_limit' }
    }

    // Применяем награду по типу
    switch (rewardType) {
      case 'ticket': {
        await ticketWalletService.addTickets(profileId, 1)
        break
      }

      case 'mass_restore': {
        // Упрощённая версия: добавляем фиксированное количество граммов (50г)
        // Полноценное восстановление 50% последней потери — в Phase 1
        const profile = await eggProfileService.getById(profileId)
        if (profile) {
          await eggProfileService.updateWeight(
            profileId,
            profile.weight + MASS_RESTORE_GRAMS,
            LEAGUE_THRESHOLDS,
          )
        }
        break
      }

      case 'loss_reduce': {
        // No-op: применяется во время боя, не после просмотра рекламы
        break
      }
    }

    return { success: true }
  }
}

export const rewardedAdService = new RewardedAdService()
