// HuntMatchmaker — подбор случайного соперника для охоты (Architecture, GDD 9.1)
// In-memory очередь онлайн-игроков, двухпроходный поиск по массе и лиге,
// фолбек на бота в Лиге роста

import { League } from '@surprise-arena/shared'
import { randomUUID } from 'crypto'

/** Конфигурация подбора (из balance.json → hunt) */
const MATCH_CONFIG = {
  narrowRange: 0.30,
  wideRange: 0.60,
} as const

/** Список имён для генерации ботов */
const BOT_NAMES = [
  'ЯйцоБот',
  'Кракен',
  'Круглик',
  'Яйцеголов',
  'Скорлупа',
  'Пасхалка',
  'Глазунья',
  'Белок',
  'Желток',
  'Курочка',
]

/** Данные онлайн-игрока в пуле */
interface OnlinePlayer {
  id: string
  weight: number
  league: League
}

/** Цель матчмейкера */
export interface MatchTarget {
  id: string | null
  displayName: string
  weight: number
  league: League
  isBot: boolean
}

export class HuntMatchmaker {
  /** In-memory пул онлайн-игроков, доступных для охоты */
  private onlinePlayers = new Map<string, OnlinePlayer>()

  // ---------------------------------------------------------------------------
  // Управление пулом
  // ---------------------------------------------------------------------------

  /** Зарегистрировать игрока как доступного для подбора */
  registerOnline(profile: { id: string; weight: number; league: League }): void {
    this.onlinePlayers.set(profile.id, {
      id: profile.id,
      weight: profile.weight,
      league: profile.league,
    })
  }

  /** Убрать игрока из пула (офлайн, в бою и т.д.) */
  unregisterOnline(profileId: string): void {
    this.onlinePlayers.delete(profileId)
  }

  /** Количество онлайн-игроков в пуле */
  getOnlineCount(): number {
    return this.onlinePlayers.size
  }

  // ---------------------------------------------------------------------------
  // Поиск цели
  // ---------------------------------------------------------------------------

  /**
   * Найти цель для нападающего.
   * Проход 1: ±30% массы, та же лига.
   * Проход 2: ±60% массы, кросс-лига.
   * Фолбек: бот (только для Лиги роста).
   */
  async findTarget(
    attackerProfile: { id: string; weight: number; league: League },
  ): Promise<{ target: MatchTarget | null; isBot: boolean }> {
    const { id, weight, league } = attackerProfile

    // Собираем кандидатов (исключаем самого нападающего)
    const candidates: OnlinePlayer[] = []
    for (const player of this.onlinePlayers.values()) {
      if (player.id !== id) {
        candidates.push(player)
      }
    }

    // Сортируем по близости массы к нападающему
    candidates.sort((a, b) => Math.abs(a.weight - weight) - Math.abs(b.weight - weight))

    // Проход 1: узкий диапазон (±30%), та же лига
    const narrowMin = weight * (1 - MATCH_CONFIG.narrowRange)
    const narrowMax = weight * (1 + MATCH_CONFIG.narrowRange)

    const narrowMatch = candidates.find(
      (c) =>
        c.league === league &&
        c.weight >= narrowMin &&
        c.weight <= narrowMax,
    )

    if (narrowMatch) {
      return {
        target: {
          id: narrowMatch.id,
          displayName: '', // Имя заполняется вызывающим кодом через профиль
          weight: narrowMatch.weight,
          league: narrowMatch.league,
          isBot: false,
        },
        isBot: false,
      }
    }

    // Проход 2: широкий диапазон (±60%), кросс-лига
    const wideMin = weight * (1 - MATCH_CONFIG.wideRange)
    const wideMax = weight * (1 + MATCH_CONFIG.wideRange)

    const wideMatch = candidates.find(
      (c) => c.weight >= wideMin && c.weight <= wideMax,
    )

    if (wideMatch) {
      return {
        target: {
          id: wideMatch.id,
          displayName: '',
          weight: wideMatch.weight,
          league: wideMatch.league,
          isBot: false,
        },
        isBot: false,
      }
    }

    // Фолбек: генерация бота (только в Лиге роста)
    if (league === League.Growth) {
      const bot = this.generateBot(weight)
      return { target: bot, isBot: true }
    }

    // В Лиге сюрпризов без соперника — возвращаем null
    return { target: null, isBot: false }
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  /** Сгенерировать бота с массой ±30% от массы нападающего (минимум 150г) */
  private generateBot(attackerWeight: number): MatchTarget {
    const range = MATCH_CONFIG.narrowRange
    // Минимальная масса бота — 150г, чтобы при победе нападающий получил награду
    // (при 100г потеря = 0 из-за minWeight floor)
    const botMinWeight = Math.max(150, Math.round(attackerWeight * (1 - range)))
    const maxWeight = Math.max(botMinWeight + 50, Math.round(attackerWeight * (1 + range)))
    const botWeight = botMinWeight + Math.floor(Math.random() * (maxWeight - botMinWeight + 1))

    const botName = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)]

    return {
      id: `bot_${randomUUID()}`,
      displayName: botName,
      weight: botWeight,
      league: League.Growth,
      isBot: true,
    }
  }
}

export const huntMatchmaker = new HuntMatchmaker()
