// HuntMatchmaker — подбор случайного соперника для охоты (Architecture, GDD 9.1)
// In-memory очередь онлайн-игроков, двухпроходный поиск по массе и лиге,
// фолбек на бота в Лиге роста

import { League } from '@surprise-arena/shared'
import { randomUUID } from 'crypto'
import { getPostgresPool } from '../../db/pool'
import { runtimeConfig } from '../../config/ConfigLoader'
import { DuelCoordinator } from './DuelCoordinator'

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
  ): Promise<{ target: MatchTarget | null; isBot: boolean; fromOnlinePool: boolean }> {
    const { id, weight, league } = attackerProfile

    // Собираем кандидатов (исключаем самого нападающего)
    const candidates: OnlinePlayer[] = []
    for (const player of this.onlinePlayers.values()) {
      if (player.id !== id) {
        candidates.push(player)
      }
    }

    // Исключаем игроков, которые уже в активном бою
    const available = candidates.filter(c => !DuelCoordinator.isInDuel(c.id))

    // Исключаем цели на пороге Surprise (gain = 0 из-за calcDefendHold)
    const exitThreshold = runtimeConfig.leagues.surpriseExitThreshold
    const eligible = available.filter(
      (c) => !(c.league === League.Surprise && c.weight <= exitThreshold),
    )

    // Сортируем по близости массы к нападающему
    eligible.sort((a, b) => Math.abs(a.weight - weight) - Math.abs(b.weight - weight))

    // Проход 1: узкий диапазон (±30%), та же лига
    // Минимальная масса цели — чтобы победа давала осмысленную награду (balance.json hunt.minTargetWeight)
    const minTargetWeight = runtimeConfig.matchmaking.minTargetWeight
    const narrowMin = Math.max(minTargetWeight, weight * (1 - MATCH_CONFIG.narrowRange))
    const narrowMax = weight * (1 + MATCH_CONFIG.narrowRange)

    const narrowMatch = eligible.find(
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
        fromOnlinePool: true,
      }
    }

    // Проход 2: широкий диапазон (±60%), кросс-лига
    const wideMin = Math.max(minTargetWeight, weight * (1 - MATCH_CONFIG.wideRange))
    const wideMax = weight * (1 + MATCH_CONFIG.wideRange)

    const wideMatch = eligible.find(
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
        fromOnlinePool: true,
      }
    }

    // Проход 3: поиск оффлайн-игроков в БД (GDD 9.1 — можно атаковать оффлайн)
    try {
      const dbTarget = await this.findTargetFromDb(id, weight, league)
      if (dbTarget && dbTarget.id && !DuelCoordinator.isInDuel(dbTarget.id)) {
        return { target: dbTarget, isBot: false, fromOnlinePool: false }
      }
    } catch (err) {
      console.error('[HuntMatchmaker] Ошибка поиска в БД:', err)
    }

    // Фолбек: генерация бота (только в Лиге роста)
    if (league === League.Growth) {
      const bot = this.generateBot(weight)
      return { target: bot, isBot: true, fromOnlinePool: false }
    }

    // В Лиге сюрпризов без соперника — возвращаем null
    return { target: null, isBot: false, fromOnlinePool: false }
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  /**
   * Поиск оффлайн-соперника в БД (GDD: можно атаковать оффлайн).
   * Ищет случайного игрока в диапазоне ±60% массы, не укрытого и без щита.
   */
  private async findTargetFromDb(
    attackerId: string,
    weight: number,
    league: League,
  ): Promise<MatchTarget | null> {
    const pool = getPostgresPool()
    // Минимальная масса цели из конфига (как для онлайн-пула)
    const minTargetWeight = runtimeConfig.matchmaking.minTargetWeight
    const wideMin = Math.max(minTargetWeight, Math.round(weight * (1 - MATCH_CONFIG.wideRange)))
    const wideMax = Math.round(weight * (1 + MATCH_CONFIG.wideRange))

    const exitThreshold = runtimeConfig.leagues.surpriseExitThreshold
    const { rows } = await pool.query(
      `SELECT id, display_name, weight, league
       FROM surprise_egg_profiles
       WHERE id != $1
         AND weight BETWEEN $2 AND $3
         AND (hide_until IS NULL OR hide_until < NOW())
         AND (shield_until IS NULL OR shield_until < NOW())
         AND NOT (league = 'surprise' AND weight <= $4)
       ORDER BY RANDOM()
       LIMIT 1`,
      [attackerId, wideMin, wideMax, exitThreshold],
    )

    if (rows.length === 0) return null

    return {
      id: rows[0].id as string,
      displayName: rows[0].display_name as string,
      weight: rows[0].weight as number,
      league: rows[0].league as League,
      isBot: false,
    }
  }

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
