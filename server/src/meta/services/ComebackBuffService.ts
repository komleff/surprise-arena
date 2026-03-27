// ComebackBuffService — усиление после разбивания (Architecture FR-13)
// Тонкая обёртка над EggProfileService, предоставляющая доменный API.
// Активация: при разбивании (DuelSettlementService).
// Деактивация: по исчерпанию побед или по таймауту (lazy evaluation).

import { eggProfileService } from './EggProfileService'
import type { EggProfile } from './EggProfileService'

export class ComebackBuffService {
  /**
   * Активен ли comeback buff у игрока?
   * Проверяет comeback_until (не истёк) и comeback_wins_left (> 0).
   */
  isActive(profile: EggProfile): boolean {
    return eggProfileService.isComebackActive(profile)
  }

  /**
   * Получить множитель усиления.
   * Возвращает comebackMultiplier если бафф активен, иначе 1.0.
   */
  getMultiplier(profile: EggProfile): number {
    if (!this.isActive(profile)) return 1.0
    return profile.comebackMultiplier ?? 1.0
  }

  /**
   * Обработать победу с активным баффом: уменьшить счётчик побед.
   * Если побед не осталось — сбросить бафф полностью.
   */
  async applyWin(profileId: string): Promise<void> {
    // Загружаем текущий профиль для проверки состояния
    const profile = await eggProfileService.getById(profileId)
    if (!profile) return

    // Если бафф неактивен — ничего не делаем
    if (!this.isActive(profile)) return

    const winsLeft = (profile.comebackWinsLeft ?? 1) - 1

    if (winsLeft <= 0) {
      // Побед не осталось — сбрасываем бафф
      await eggProfileService.clearComeback(profileId)
    } else {
      // Уменьшаем счётчик
      await eggProfileService.decrementComebackWins(profileId)
    }
  }
}

export const comebackBuffService = new ComebackBuffService()
