// ============================================================================
// Маршруты Surprise Arena — основные игровые эндпоинты (Architecture 5.1)
// ============================================================================

import { Router, Request, Response } from 'express'
import { eggProfileService } from '../services/EggProfileService'
import { battleLogService } from '../services/BattleLogService'
import { ticketWalletService } from '../services/TicketWalletService'
import { shardWalletService } from '../services/ShardWalletService'

const router = Router()

// ---------------------------------------------------------------------------
// GET /bootstrap — агрегат главного экрана
// ---------------------------------------------------------------------------

router.get('/bootstrap', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    const profile = await eggProfileService.getById(profileId)
    if (!profile) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль не найден',
      })
    }

    // Получаем билеты и осколки параллельно
    const [tickets, shardBalance, unreadJournalCount] = await Promise.all([
      ticketWalletService.getTickets(profileId),
      shardWalletService.getBalance(profileId),
      battleLogService.getUnreadCount(profileId),
    ])

    // Формируем comeback-бафф (lazy evaluation)
    const comebackActive = eggProfileService.isComebackActive(profile)
    const comeback = comebackActive
      ? {
          active: true,
          winsLeft: profile.comebackWinsLeft ?? 0,
          multiplier: profile.comebackMultiplier ?? 1,
          expiresAt: profile.comebackUntil?.toISOString(),
        }
      : null

    // Ежечасный приз — заглушка (HourlyPrizeService ещё не реализован)
    const hourlyPrize = {
      nextAt: new Date(
        Date.now() + 60 * 60 * 1000,
      ).toISOString(),
      myPosition: null,
      expectedPrize: null,
    }

    return res.json({
      profile: {
        id: profile.id,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl ?? undefined,
        weight: profile.weight,
        league: profile.league,
        isHidden: eggProfileService.isHidden(profile),
        isShielded: eggProfileService.isShielded(profile),
        isPremium: eggProfileService.isPremium(profile),
        isVip: eggProfileService.isVip(profile),
      },
      tickets,
      shards: { balance: shardBalance },
      comeback,
      unreadJournalCount,
      hourlyPrize,
    })
  } catch (err) {
    console.error('[surprise/bootstrap] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка получения данных главного экрана',
    })
  }
})

// ---------------------------------------------------------------------------
// POST /hunt/start — начать охоту
// ---------------------------------------------------------------------------

router.post('/hunt/start', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    const profile = await eggProfileService.getById(profileId)
    if (!profile) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль не найден',
      })
    }

    // Проверяем наличие билетов (списание: huntCost = 1)
    const deducted = await ticketWalletService.deduct(profileId, 1)
    if (!deducted) {
      return res.status(400).json({
        error: 'insufficient_tickets',
        message: 'Недостаточно билетов для охоты',
      })
    }

    // TODO: HuntMatchmaker.findTarget → DuelCoordinator.startHunt
    // Подбор цели и создание комнаты будет подключено после реализации HuntMatchmaker
    // Временно возвращаем ошибку — матчмейкер не готов
    // Возвращаем билет, т.к. бой не начался
    await ticketWalletService.refund(profileId, 1)

    return res.status(501).json({
      error: 'not_implemented',
      message: 'HuntMatchmaker ещё не реализован',
    })
  } catch (err) {
    console.error('[surprise/hunt/start] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка начала охоты',
    })
  }
})

// ---------------------------------------------------------------------------
// POST /raid/start — начать рейд
// ---------------------------------------------------------------------------

router.post('/raid/start', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    const { targetPlayerId } = req.body as { targetPlayerId?: string }
    if (!targetPlayerId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поле targetPlayerId обязательно',
      })
    }

    const profile = await eggProfileService.getById(profileId)
    if (!profile) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль нападающего не найден',
      })
    }

    const target = await eggProfileService.getById(targetPlayerId)
    if (!target) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль цели не найден',
      })
    }

    // Проверяем, что цель не в укрытии и не под щитом
    if (eggProfileService.isHidden(target)) {
      return res.status(400).json({
        error: 'target_hidden',
        message: 'Цель находится в укрытии',
      })
    }

    if (eggProfileService.isShielded(target)) {
      return res.status(400).json({
        error: 'target_shielded',
        message: 'Цель защищена щитом лидера',
      })
    }

    // Нельзя атаковать самого себя
    if (profileId === targetPlayerId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Нельзя атаковать самого себя',
      })
    }

    // TODO: RaidService — проверка кулдауна пары, расчёт стоимости рейда
    // TODO: DuelCoordinator.startRaid — создание комнаты
    return res.status(501).json({
      error: 'not_implemented',
      message: 'RaidService ещё не реализован',
    })
  } catch (err) {
    console.error('[surprise/raid/start] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка начала рейда',
    })
  }
})

// ---------------------------------------------------------------------------
// POST /revenge/start — ответный рейд
// ---------------------------------------------------------------------------

router.post('/revenge/start', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    const { logEntryId } = req.body as { logEntryId?: string }
    if (!logEntryId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поле logEntryId обязательно',
      })
    }

    const profile = await eggProfileService.getById(profileId)
    if (!profile) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль не найден',
      })
    }

    // Проверяем доступность реванша по записи журнала
    const revengeInfo = await battleLogService.canRevenge(logEntryId)
    if (!revengeInfo.canRevenge || !revengeInfo.opponentId) {
      return res.status(400).json({
        error: 'revenge_unavailable',
        message: 'Ответный рейд недоступен для этой записи',
      })
    }

    const target = await eggProfileService.getById(revengeInfo.opponentId)
    if (!target) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль противника не найден',
      })
    }

    // Проверяем, что цель не в укрытии
    if (eggProfileService.isHidden(target)) {
      return res.status(400).json({
        error: 'target_hidden',
        message: 'Цель находится в укрытии',
      })
    }

    // TODO: DuelCoordinator.startRevenge — создание комнаты (bypass cooldown)
    return res.status(501).json({
      error: 'not_implemented',
      message: 'Revenge через DuelCoordinator ещё не подключён',
    })
  } catch (err) {
    console.error('[surprise/revenge/start] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка начала ответного рейда',
    })
  }
})

// ---------------------------------------------------------------------------
// GET /leaderboard — рейтинг игроков
// ---------------------------------------------------------------------------

router.get('/leaderboard', async (req: Request, res: Response) => {
  try {
    const limit = Math.min(
      Math.max(parseInt(req.query.limit as string, 10) || 50, 1),
      100,
    )
    const cursor = (req.query.cursor as string) || undefined

    // TODO: LeaderboardService.getLeaderboard — отфильтрованный рейтинг
    // Пока возвращаем заглушку
    return res.status(501).json({
      error: 'not_implemented',
      message: 'LeaderboardService ещё не реализован',
    })
  } catch (err) {
    console.error('[surprise/leaderboard] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка получения рейтинга',
    })
  }
})

// ---------------------------------------------------------------------------
// GET /profile/:id — публичный профиль игрока
// ---------------------------------------------------------------------------

router.get('/profile/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params
    if (!id) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Идентификатор профиля обязателен',
      })
    }

    const profile = await eggProfileService.getById(id)
    if (!profile) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль не найден',
      })
    }

    const requesterId = req.headers['x-profile-id'] as string | undefined

    // TODO: CollectionService — количество фигурок
    // TODO: LeaderboardService — позиция в рейтинге, стоимость рейда
    const publicProfile = {
      id: profile.id,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl ?? undefined,
      weight: profile.weight,
      league: profile.league,
      position: 0, // TODO: LeaderboardService
      figurineCount: 0, // TODO: CollectionService
      uniqueFigurineCount: 0, // TODO: CollectionService
      raidCost: 2, // TODO: рассчитать по позиции
      canRaid:
        !!requesterId &&
        requesterId !== id &&
        !eggProfileService.isHidden(profile) &&
        !eggProfileService.isShielded(profile),
    }

    return res.json(publicProfile)
  } catch (err) {
    console.error('[surprise/profile/:id] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка получения профиля',
    })
  }
})

// ---------------------------------------------------------------------------
// GET /journal — журнал событий
// ---------------------------------------------------------------------------

router.get('/journal', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    const profile = await eggProfileService.getById(profileId)
    if (!profile) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль не найден',
      })
    }

    const entries = await battleLogService.getLog(profileId)
    return res.json({ entries })
  } catch (err) {
    console.error('[surprise/journal] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка получения журнала',
    })
  }
})

// ---------------------------------------------------------------------------
// POST /journal/read — пометить записи прочитанными
// ---------------------------------------------------------------------------

router.post('/journal/read', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    const { entryIds } = req.body as { entryIds?: string[] }
    if (!entryIds || !Array.isArray(entryIds) || entryIds.length === 0) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поле entryIds должно быть непустым массивом строк',
      })
    }

    // Проверяем, что все элементы — строки
    if (!entryIds.every((id) => typeof id === 'string')) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Все элементы entryIds должны быть строками',
      })
    }

    await battleLogService.markRead(profileId, entryIds)
    return res.json({ success: true })
  } catch (err) {
    console.error('[surprise/journal/read] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка пометки записей прочитанными',
    })
  }
})

// ---------------------------------------------------------------------------
// POST /hide/buy — купить укрытие (Architecture: hide/start)
// ---------------------------------------------------------------------------

router.post('/hide/buy', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    const { hours } = req.body as { hours?: number }
    if (!hours || typeof hours !== 'number' || hours <= 0) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поле hours должно быть положительным числом',
      })
    }

    // TODO: HideService.buyHide — проверка кулдауна, списание билетов, установка hide_until
    return res.status(501).json({
      error: 'not_implemented',
      message: 'HideService ещё не реализован',
    })
  } catch (err) {
    console.error('[surprise/hide/buy] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка покупки укрытия',
    })
  }
})

// ---------------------------------------------------------------------------
// POST /hide/stop — досрочный выход из укрытия
// ---------------------------------------------------------------------------

router.post('/hide/stop', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    // TODO: HideService.stopHide — сброс hide_until
    return res.status(501).json({
      error: 'not_implemented',
      message: 'HideService ещё не реализован',
    })
  } catch (err) {
    console.error('[surprise/hide/stop] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка выхода из укрытия',
    })
  }
})

// ---------------------------------------------------------------------------
// POST /shop/buy-shards — покупка осколков за платформенную валюту
// ---------------------------------------------------------------------------

router.post('/shop/buy-shards', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    const { skuId, platformTxId } = req.body as {
      skuId?: string
      platformTxId?: string
    }
    if (!skuId || !platformTxId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поля skuId и platformTxId обязательны',
      })
    }

    // TODO: ShopService — проверка платформенной транзакции, начисление осколков
    return res.status(501).json({
      error: 'not_implemented',
      message: 'ShopService ещё не реализован',
    })
  } catch (err) {
    console.error('[surprise/shop/buy-shards] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка покупки осколков',
    })
  }
})

// ---------------------------------------------------------------------------
// POST /shop/buy-item — покупка товара за осколки
// ---------------------------------------------------------------------------

router.post('/shop/buy-item', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    const { itemId, idempotencyKey } = req.body as {
      itemId?: string
      idempotencyKey?: string
    }
    if (!itemId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поле itemId обязательно',
      })
    }

    // TODO: ShopService — списание осколков, выдача товара
    return res.status(501).json({
      error: 'not_implemented',
      message: 'ShopService ещё не реализован',
    })
  } catch (err) {
    console.error('[surprise/shop/buy-item] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка покупки товара',
    })
  }
})

// ---------------------------------------------------------------------------
// POST /shop/buy-vip — покупка VIP за платформенную валюту
// ---------------------------------------------------------------------------

router.post('/shop/buy-vip', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    const { skuId, platformTxId } = req.body as {
      skuId?: string
      platformTxId?: string
    }
    if (!skuId || !platformTxId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поля skuId и platformTxId обязательны',
      })
    }

    // TODO: ShopService — проверка платформенной транзакции, выдача VIP
    return res.status(501).json({
      error: 'not_implemented',
      message: 'ShopService ещё не реализован',
    })
  } catch (err) {
    console.error('[surprise/shop/buy-vip] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка покупки VIP',
    })
  }
})

// ---------------------------------------------------------------------------
// POST /rewarded/claim — подтверждение просмотра рекламного видео
// ---------------------------------------------------------------------------

router.post('/rewarded/claim', async (req: Request, res: Response) => {
  try {
    const profileId = req.headers['x-profile-id'] as string | undefined
    if (!profileId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Заголовок x-profile-id обязателен',
      })
    }

    const { rewardType, platformAdSignature, idempotencyKey } = req.body as {
      rewardType?: string
      platformAdSignature?: string
      idempotencyKey?: string
    }
    if (!rewardType) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поле rewardType обязательно',
      })
    }

    // TODO: RewardedAdService — проверка подписи, начисление награды
    return res.status(501).json({
      error: 'not_implemented',
      message: 'RewardedAdService ещё не реализован',
    })
  } catch (err) {
    console.error('[surprise/rewarded/claim] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка получения награды за рекламу',
    })
  }
})

export default router
