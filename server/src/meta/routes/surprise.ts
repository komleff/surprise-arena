// ============================================================================
// Маршруты Surprise Arena — основные игровые эндпоинты (Architecture 5.1)
// Все маршруты защищены JWT через authMiddleware.
// ============================================================================

import { Router, Request, Response } from 'express'
import { eggProfileService } from '../services/EggProfileService'
import { homeAggregateService, NotFoundError } from '../services/HomeAggregateService'
import { battleLogService } from '../services/BattleLogService'
import { ticketWalletService } from '../services/TicketWalletService'
import { shardWalletService } from '../services/ShardWalletService'
import { shopService } from '../services/ShopService'
import { leaderboardService } from '../services/LeaderboardService'
import { hideService } from '../services/HideService'
import { huntMatchmaker } from '../services/HuntMatchmaker'
import { duelCoordinator } from '../services/DuelCoordinator'
import { raidService } from '../services/RaidService'
import { collectionService } from '../services/CollectionService'
import { rewardedAdService } from '../services/RewardedAdService'
import { authMiddleware, AuthRequest } from '../middleware/authMiddleware'
import { yandexPaymentVerifier } from '../platform/YandexPaymentVerifier'
import type { DuelConfig } from '../services/DuelResolver'
import type { DuelParticipant } from '../services/DuelCoordinator'
import { runtimeConfig } from '../../config/ConfigLoader'
import { getPostgresPool } from '../../db/pool'
import { cache } from '../../db/cache'

const router = Router()

/**
 * Построить конфигурацию боя из runtimeConfig (battle + leagues).
 * runtimeConfig загружается один раз при старте сервера (синглтон);
 * функция вынесена для читаемости, а не для hot-reload.
 */
function getDuelConfig(): DuelConfig {
  return {
    lossPct: runtimeConfig.battle.lossPct,
    gainRatio: runtimeConfig.battle.gainRatio,
    fleeTaxPct: runtimeConfig.battle.fleeTaxPct,
    minChance: runtimeConfig.battle.minChance,
    k: runtimeConfig.battle.k,
    actionShiftAA: runtimeConfig.battle.actionShiftAA,
    actionShiftAD: runtimeConfig.battle.actionShiftAD,
    baseFlee: runtimeConfig.battle.baseFlee,
    fleeWeightFactor: runtimeConfig.battle.fleeWeightFactor,
    minWeight: runtimeConfig.leagues.minWeight,
    surpriseExitThreshold: runtimeConfig.leagues.surpriseExitThreshold,
    attackerChoiceTimeout: runtimeConfig.battle.attackerChoiceTimeout,
    responseTimeout: runtimeConfig.battle.responseTimeout,
    premiumGainBonus: runtimeConfig.premium.premiumGainBonus,
    vipGainBonus: runtimeConfig.premium.vipGainBonus,
    comebackInSurpriseLeague: runtimeConfig.comeback.comebackInSurpriseLeague ?? true,
  }
}

// Все маршруты требуют JWT-аутентификацию
router.use(authMiddleware)

// ---------------------------------------------------------------------------
// GET /bootstrap — агрегат главного экрана
// ---------------------------------------------------------------------------

router.get('/bootstrap', async (req: Request, res: Response) => {
  try {
    const profileId = (req as AuthRequest).profileId

    // Делегируем сборку данных в HomeAggregateService (F-06)
    const homeData = await homeAggregateService.getHomeData(profileId)

    // Добавляем балансные подсказки для клиента
    return res.json({
      ...homeData,
      balanceHints: {
        surpriseExitThreshold: runtimeConfig.leagues.surpriseExitThreshold,
        lossPct: runtimeConfig.battle.lossPct,
        gainRatio: runtimeConfig.battle.gainRatio,
        minWeight: runtimeConfig.leagues.minWeight,
        premiumGainBonus: runtimeConfig.premium.premiumGainBonus,
        vipGainBonus: runtimeConfig.premium.vipGainBonus,
      },
    })
  } catch (err) {
    // Профиль не найден — HomeAggregateService бросает NotFoundError
    if (err instanceof NotFoundError) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль не найден',
      })
    }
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
    const profileId = (req as AuthRequest).profileId

    // Получаем профиль нападающего
    const profile = await eggProfileService.getById(profileId)
    if (!profile) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль не найден',
      })
    }

    // Проверяем укрытие атакующего (GDD 9.3: в укрытии нельзя атаковать)
    if (eggProfileService.isHidden(profile)) {
      return res.status(400).json({
        error: 'attacker_hidden',
        message: 'Нельзя атаковать из укрытия',
      })
    }

    // Проверяем наличие билетов (стоимость охоты из конфига)
    const huntCost = runtimeConfig.economy.huntCost
    const ticketBalance = await ticketWalletService.getTickets(profileId)
    if (ticketBalance.count < huntCost) {
      return res.status(400).json({
        error: 'insufficient_tickets',
        message: 'Недостаточно билетов для охоты',
      })
    }

    // Регистрируем нападающего как онлайн в пуле матчмейкера
    huntMatchmaker.registerOnline(profile)

    // Подбираем цель
    const matchResult = await huntMatchmaker.findTarget(profile)

    if (!matchResult.target) {
      // Цель не найдена — убираем игрока из пула, билет не списываем
      huntMatchmaker.unregisterOnline(profileId)
      return res.status(400).json({
        error: 'no_target',
        message: 'Не удалось найти соперника',
      })
    }

    // Списываем билеты атомарно (reserve — refund при safety-таймере если WS не создастся)
    const deducted = await ticketWalletService.deduct(profileId, huntCost)
    if (!deducted) {
      huntMatchmaker.unregisterOnline(profileId)
      return res.status(400).json({
        error: 'insufficient_tickets',
        message: 'Недостаточно билетов для охоты',
      })
    }

    // Формируем участников боя (с comeback-баффами)
    const attackerComebackActive = eggProfileService.isComebackActive(profile)
    const attackerPremium = eggProfileService.isPremium(profile)
    const attackerVip = eggProfileService.isVip(profile)
    const attacker: DuelParticipant = {
      id: profile.id,
      displayName: profile.displayName,
      weight: profile.weight,
      league: profile.league,
      comebackActive: attackerComebackActive,
      comebackMultiplier: attackerComebackActive ? (profile.comebackMultiplier ?? 1) : 1,
      premiumActive: attackerPremium,
      vipActive: attackerVip,
    }

    // Если цель — реальный игрок, подгружаем профиль для имени и comeback/premium
    let targetDisplayName = matchResult.target.displayName
    let defenderComebackActive = false
    let defenderComebackMultiplier = 1
    let defenderPremium = false
    let defenderVip = false
    if (!matchResult.isBot && matchResult.target.id) {
      const targetProfile = await eggProfileService.getById(matchResult.target.id)
      if (targetProfile) {
        targetDisplayName = targetProfile.displayName
        defenderComebackActive = eggProfileService.isComebackActive(targetProfile)
        defenderComebackMultiplier = defenderComebackActive ? (targetProfile.comebackMultiplier ?? 1) : 1
        defenderPremium = eggProfileService.isPremium(targetProfile)
        defenderVip = eggProfileService.isVip(targetProfile)
      }
    }

    const defender: DuelParticipant = {
      id: matchResult.target.id ?? `bot_${Date.now()}`,
      displayName: targetDisplayName,
      weight: matchResult.target.weight,
      league: matchResult.target.league,
      isBot: matchResult.isBot,
      comebackActive: defenderComebackActive,
      comebackMultiplier: defenderComebackMultiplier,
      premiumActive: defenderPremium,
      vipActive: defenderVip,
    }

    // Убираем игроков из пула только если они там были (online pool, не DB fallback)
    huntMatchmaker.unregisterOnline(profile.id)
    if (matchResult.fromOnlinePool && !matchResult.isBot && matchResult.target.id) {
      huntMatchmaker.unregisterOnline(matchResult.target.id)
    }

    // Создаём комнату через DuelCoordinator (передаём fromOnlinePool для safety-компенсации)
    let duelResult
    try {
      duelResult = await duelCoordinator.startHunt(
        attacker,
        defender,
        getDuelConfig(),
        huntCost,
        matchResult.fromOnlinePool,
      )
    } catch (duelErr) {
      // Если не удалось создать бой — возвращаем билеты и восстанавливаем в пуле
      await ticketWalletService.refund(profileId, huntCost)
      huntMatchmaker.registerOnline(profile)
      // Восстанавливаем защитника только если он был из online pool
      const errMsg = duelErr instanceof Error ? duelErr.message : ''
      if (matchResult.fromOnlinePool && errMsg !== 'DEFENDER_IN_DUEL' && !matchResult.isBot && matchResult.target.id) {
        huntMatchmaker.registerOnline(matchResult.target as Parameters<typeof huntMatchmaker.registerOnline>[0])
      }

      const message = duelErr instanceof Error ? duelErr.message : 'Ошибка создания боя'
      if (message === 'ALREADY_IN_DUEL' || message === 'DEFENDER_IN_DUEL') {
        return res.status(409).json({
          error: 'already_in_duel',
          message: 'Один из участников уже в активном бою',
        })
      }
      throw duelErr
    }

    // Снимаем щит атакующего (GDD 9.4: снимается любой собственной атакой)
    // best-effort — бой уже создан, ошибка снятия не должна ломать ответ
    // Укрытие не снимаем — оно проверено fail-fast выше
    try {
      if (eggProfileService.isShielded(profile)) {
        await eggProfileService.removeShield(profileId)
      }
    } catch (shieldErr) {
      console.error('[surprise/hunt/start] Ошибка снятия щита (не фатально):', shieldErr)
    }

    return res.json({
      duelId: duelResult.duelId,
      joinToken: duelResult.attackerJoinToken,
      target: {
        id: defender.id,
        displayName: defender.displayName,
        weight: defender.weight,
        league: defender.league,
        isBot: defender.isBot ?? false,
      },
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
    const profileId = (req as AuthRequest).profileId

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

    // Проверяем укрытие атакующего (GDD 9.3: в укрытии нельзя атаковать)
    if (eggProfileService.isHidden(profile)) {
      return res.status(400).json({
        error: 'attacker_hidden',
        message: 'Нельзя атаковать из укрытия',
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

    // Получаем позицию цели в рейтинге
    const targetPosition = await leaderboardService.getPosition(targetPlayerId)

    // Рассчитываем стоимость рейда по позиции
    const raidCost = raidService.getRaidCost(targetPosition ?? Infinity)

    // Валидируем рейд (минимальная масса, укрытие, щит, cooldown)
    const validation = raidService.validateRaid(profile, target, 'raid')
    if (!validation.valid) {
      return res.status(400).json({
        error: 'raid_validation_failed',
        message: validation.error ?? 'Рейд невозможен',
      })
    }

    // Проверяем cooldown пары
    const cooldownActive = await raidService.checkCooldown(profileId, targetPlayerId)
    if (cooldownActive) {
      return res.status(400).json({
        error: 'raid_cooldown',
        message: 'Рейд на этого игрока ещё на перезарядке',
      })
    }

    // Списываем билеты атомарно (reserve — refund при safety-таймере если WS не создастся)
    const deducted = await ticketWalletService.deduct(profileId, raidCost)
    if (!deducted) {
      return res.status(400).json({
        error: 'insufficient_tickets',
        message: `Недостаточно билетов для рейда (нужно ${raidCost})`,
      })
    }

    // Формируем участников боя (с comeback + premium/VIP)
    const raidAttackerComeback = eggProfileService.isComebackActive(profile)
    const attacker: DuelParticipant = {
      id: profile.id,
      displayName: profile.displayName,
      weight: profile.weight,
      league: profile.league,
      comebackActive: raidAttackerComeback,
      comebackMultiplier: raidAttackerComeback ? (profile.comebackMultiplier ?? 1) : 1,
      premiumActive: eggProfileService.isPremium(profile),
      vipActive: eggProfileService.isVip(profile),
    }

    const raidDefenderComeback = eggProfileService.isComebackActive(target)
    const defender: DuelParticipant = {
      id: target.id,
      displayName: target.displayName,
      weight: target.weight,
      league: target.league,
      comebackActive: raidDefenderComeback,
      comebackMultiplier: raidDefenderComeback ? (target.comebackMultiplier ?? 1) : 1,
      premiumActive: eggProfileService.isPremium(target),
      vipActive: eggProfileService.isVip(target),
    }

    // Создаём комнату через DuelCoordinator
    let duelResult
    try {
      duelResult = await duelCoordinator.startRaid(
        attacker,
        defender,
        getDuelConfig(),
        raidCost,
      )
    } catch (duelErr) {
      // Если не удалось создать бой — возвращаем билеты
      await ticketWalletService.refund(profileId, raidCost)
      const message = duelErr instanceof Error ? duelErr.message : 'Ошибка создания боя'
      if (message === 'ALREADY_IN_DUEL' || message === 'DEFENDER_IN_DUEL') {
        return res.status(409).json({
          error: 'already_in_duel',
          message: 'Один из участников уже в активном бою',
        })
      }
      throw duelErr
    }

    // Записываем факт рейда (для cooldown) ПОСЛЕ успешного создания боя.
    // Если запись не удалась — не фатально: бой уже создан, TTL cooldown сбросится сам.
    try {
      await raidService.recordRaid(profileId, targetPlayerId)
    } catch (recordErr) {
      console.error(
        '[surprise/raid/start] Ошибка записи cooldown рейда (не фатально, бой уже создан):',
        recordErr,
      )
    }

    // Снимаем щит атакующего (GDD 9.4: снимается любой собственной атакой)
    // best-effort — бой уже создан, ошибка снятия не должна ломать ответ
    // Укрытие не снимаем — оно проверено fail-fast выше
    try {
      if (eggProfileService.isShielded(profile)) {
        await eggProfileService.removeShield(profileId)
      }
    } catch (shieldErr) {
      console.error('[surprise/raid/start] Ошибка снятия щита (не фатально):', shieldErr)
    }

    return res.json({
      duelId: duelResult.duelId,
      joinToken: duelResult.attackerJoinToken,
      target: {
        id: target.id,
        displayName: target.displayName,
        weight: target.weight,
        league: target.league,
      },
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
    const profileId = (req as AuthRequest).profileId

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

    // Проверяем укрытие атакующего (GDD 9.3: в укрытии нельзя атаковать)
    if (eggProfileService.isHidden(profile)) {
      return res.status(400).json({
        error: 'attacker_hidden',
        message: 'Нельзя атаковать из укрытия',
      })
    }

    // Проверяем доступность реванша по записи журнала
    const revengeInfo = await battleLogService.canRevenge(logEntryId, profileId)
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

    // Проверяем минимальную массу для рейда/реванша (GDD: реванш обходит только cooldown)
    if (profile.weight < runtimeConfig.raid.minRaidWeight) {
      return res.status(400).json({
        error: 'insufficient_weight',
        message: `Минимальная масса для рейда: ${runtimeConfig.raid.minRaidWeight}г`,
      })
    }

    // Проверяем, что цель не в укрытии
    if (eggProfileService.isHidden(target)) {
      return res.status(400).json({
        error: 'target_hidden',
        message: 'Цель находится в укрытии',
      })
    }

    // Проверяем, что цель не под щитом (GDD: реванш обходит cooldown, но не щит)
    if (eggProfileService.isShielded(target)) {
      return res.status(400).json({
        error: 'target_shielded',
        message: 'Цель защищена щитом лидера',
      })
    }

    // Получаем позицию цели и рассчитываем стоимость рейда (GDD 13: обычная стоимость)
    const targetPosition = await leaderboardService.getPosition(revengeInfo.opponentId)
    const raidCost = raidService.getRaidCost(targetPosition ?? Infinity)

    // Списываем билеты атомарно (reserve — refund при safety-таймере если WS не создастся)
    const deducted = await ticketWalletService.deduct(profileId, raidCost)
    if (!deducted) {
      return res.status(400).json({
        error: 'insufficient_tickets',
        message: `Недостаточно билетов для ответного рейда (нужно ${raidCost})`,
      })
    }

    // Формируем участников боя (с comeback + premium/VIP)
    const revengeAttackerComeback = eggProfileService.isComebackActive(profile)
    const attacker: DuelParticipant = {
      id: profile.id,
      displayName: profile.displayName,
      weight: profile.weight,
      league: profile.league,
      comebackActive: revengeAttackerComeback,
      comebackMultiplier: revengeAttackerComeback ? (profile.comebackMultiplier ?? 1) : 1,
      premiumActive: eggProfileService.isPremium(profile),
      vipActive: eggProfileService.isVip(profile),
    }

    const revengeDefenderComeback = eggProfileService.isComebackActive(target)
    const defender: DuelParticipant = {
      id: target.id,
      displayName: target.displayName,
      weight: target.weight,
      league: target.league,
      comebackActive: revengeDefenderComeback,
      comebackMultiplier: revengeDefenderComeback ? (target.comebackMultiplier ?? 1) : 1,
      premiumActive: eggProfileService.isPremium(target),
      vipActive: eggProfileService.isVip(target),
    }

    // Создаём комнату через DuelCoordinator (реванш обходит cooldown)
    let duelResult
    try {
      duelResult = await duelCoordinator.startRevenge(
        attacker,
        defender,
        getDuelConfig(),
        raidCost,
      )
    } catch (duelErr) {
      // Если не удалось создать бой — возвращаем билеты
      await ticketWalletService.refund(profileId, raidCost)
      const message = duelErr instanceof Error ? duelErr.message : 'Ошибка создания боя'
      if (message === 'ALREADY_IN_DUEL' || message === 'DEFENDER_IN_DUEL') {
        return res.status(409).json({
          error: 'already_in_duel',
          message: 'Один из участников уже в активном бою',
        })
      }
      throw duelErr
    }

    // Снимаем щит атакующего (GDD 9.4: снимается любой собственной атакой)
    // best-effort — бой уже создан, ошибка снятия не должна ломать ответ
    // Укрытие не снимаем — оно проверено fail-fast выше
    try {
      if (eggProfileService.isShielded(profile)) {
        await eggProfileService.removeShield(profileId)
      }
    } catch (shieldErr) {
      console.error('[surprise/revenge/start] Ошибка снятия щита (не фатально):', shieldErr)
    }

    return res.json({
      duelId: duelResult.duelId,
      joinToken: duelResult.attackerJoinToken,
      raidCost,
      target: {
        id: target.id,
        displayName: target.displayName,
        weight: target.weight,
        league: target.league,
      },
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
// GET /duel/result/:duelId — результат завершённого боя (BUG-4, Reconnect-Safety)
// ---------------------------------------------------------------------------

router.get('/duel/result/:duelId', async (req: Request, res: Response) => {
  try {
    const profileId = (req as AuthRequest).profileId
    const { duelId } = req.params

    if (!duelId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Параметр duelId обязателен',
      })
    }

    // Запрос результата с проверкой участия (замечание A5 архитектора)
    // JOIN с profiles для displayName (необходим для DuelSnapshot)
    const pool = getPostgresPool()
    const { rows } = await pool.query(
      `SELECT d.id, d.attacker_id, d.defender_id, d.mode,
              d.attacker_snapshot_weight, d.defender_snapshot_weight,
              d.attacker_action, d.defender_action,
              d.outcome_type, d.weight_delta_attacker, d.weight_delta_defender,
              d.is_break, d.is_bot_defender, d.settled, d.created_at,
              a.display_name AS attacker_name,
              def.display_name AS defender_name
       FROM surprise_duel_sessions d
       LEFT JOIN surprise_egg_profiles a ON a.id = d.attacker_id
       LEFT JOIN surprise_egg_profiles def ON def.id = d.defender_id
       WHERE d.id = $1 AND (d.attacker_id = $2 OR d.defender_id = $2)`,
      [duelId, profileId],
    )

    if (rows.length === 0) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Результат боя не найден или вы не участник',
      })
    }

    const session = rows[0]
    return res.json({
      duelId: session.id,
      settled: session.settled,
      mode: session.mode,
      outcomeType: session.outcome_type,
      attacker: {
        id: session.attacker_id,
        displayName: session.attacker_name ?? 'Нападающий',
        weight: session.attacker_snapshot_weight,
        weightDelta: session.weight_delta_attacker,
        action: session.attacker_action,
      },
      defender: {
        id: session.defender_id ?? 'bot',
        displayName: session.is_bot_defender ? 'Бот' : (session.defender_name ?? 'Защитник'),
        weight: session.defender_snapshot_weight,
        weightDelta: session.weight_delta_defender,
        action: session.defender_action,
      },
      isBreak: session.is_break,
      figurine: null,
      isBotDefender: session.is_bot_defender,
      createdAt: session.created_at,
    })
  } catch (err) {
    console.error('[surprise/duel/result] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка получения результата боя',
    })
  }
})

// ---------------------------------------------------------------------------
// GET /leaderboard — рейтинг игроков
// ---------------------------------------------------------------------------

router.get('/leaderboard', async (req: Request, res: Response) => {
  try {
    const profileId = (req as AuthRequest).profileId
    const limit = Math.min(
      Math.max(parseInt(req.query.limit as string, 10) || 50, 1),
      100,
    )
    const offset = Math.max(parseInt(req.query.offset as string, 10) || 0, 0)

    const entries = await leaderboardService.getLeaderboard(limit, offset, profileId)
    return res.json({ entries })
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

    const requesterId = (req as AuthRequest).profileId

    // Получаем позицию, статистику коллекции параллельно
    const [position, collectionStats] = await Promise.all([
      leaderboardService.getPosition(id),
      collectionService.getCollectionStats(id),
    ])

    // Стоимость рейда по позиции цели
    const raidCost = raidService.getRaidCost(position ?? Infinity)

    const publicProfile = {
      id: profile.id,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl ?? undefined,
      weight: profile.weight,
      league: profile.league,
      position: position ?? 0,
      figurineCount: collectionStats.total,
      uniqueFigurineCount: collectionStats.unique,
      raidCost,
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
    const profileId = (req as AuthRequest).profileId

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
    const profileId = (req as AuthRequest).profileId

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
    const profileId = (req as AuthRequest).profileId

    const { hours } = req.body as { hours?: number }
    if (!hours || typeof hours !== 'number' || hours <= 0) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поле hours должно быть положительным числом',
      })
    }

    // Пересчитываем часы в блоки (каждый блок = 2 часа)
    const blocks = Math.ceil(hours / 2)

    const profile = await eggProfileService.getById(profileId)
    if (!profile) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль не найден',
      })
    }

    const result = await hideService.buyHide(profileId, blocks)

    // Обновляем активность при покупке укрытия (GDD 9.7) — best-effort
    try {
      await eggProfileService.touchActivity(profileId)
    } catch (activityErr) {
      console.error('[surprise/hide/buy] Ошибка обновления активности (не фатально):', activityErr)
    }

    return res.json(result)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ошибка покупки укрытия'
    if (message.includes('перезарядке') || message.includes('Недостаточно') || message.includes('Уже в укрытии') || message.includes('Количество блоков')) {
      return res.status(400).json({ error: 'validation_error', message })
    }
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
    const profileId = (req as AuthRequest).profileId

    const profile = await eggProfileService.getById(profileId)
    if (!profile) {
      return res.status(404).json({
        error: 'not_found',
        message: 'Профиль не найден',
      })
    }

    await hideService.stopHide(profileId)
    return res.json({ success: true })
  } catch (err) {
    console.error('[surprise/hide/stop] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка выхода из укрытия',
    })
  }
})

// ---------------------------------------------------------------------------
// GET /shop/catalog — каталог магазина (server-authority)
// ---------------------------------------------------------------------------

router.get('/shop/catalog', async (_req: Request, res: Response) => {
  try {
    const config = shopService.getCatalog()
    // Маппим серверный конфиг → клиентский DTO ShopCatalog
    return res.json({
      shardPackages: config.shardPackages.map((p) => ({
        skuId: p.skuId,
        price: p.priceYans,
        shards: p.shards,
        currency: '₽',
      })),
      ticketPackages: config.ticketPackages.map((p) => ({
        skuId: p.skuId,
        tickets: p.tickets,
        priceShards: p.priceShards,
      })),
      hideResetPriceShards: config.hideResetPriceShards,
      vipPackages: config.vipPackages.map((p) => ({
        skuId: p.skuId,
        durationHours: p.durationHours,
        price: p.priceYans,
        currency: '₽',
      })),
    })
  } catch (err) {
    console.error('[surprise/shop/catalog] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка загрузки каталога',
    })
  }
})

// ---------------------------------------------------------------------------
// Верификация платежа — общая логика для всех shop-эндпоинтов
// ---------------------------------------------------------------------------

/**
 * Верифицирует платёж через платформенный SDK.
 * Возвращает объект ошибки или null если платёж валиден.
 */
function verifyPlatformPayment(
  platformType: string | undefined,
  purchaseToken: string,
  signature: string | undefined,
  expectedSkuId?: string,
): { error: string; message: string } | null {
  const isProduction = process.env.NODE_ENV === 'production'

  if (platformType === 'yandex') {
    const result = yandexPaymentVerifier.verify(purchaseToken, signature ?? '')
    if (!result.valid) {
      return { error: 'payment_verification_failed', message: result.error || 'Ошибка верификации платежа' }
    }
    // Fail-closed: если ожидается SKU, требуем его наличия в подписанном payload
    if (expectedSkuId) {
      const actualSkuId = result.purchaseData?.product?.id
      if (!actualSkuId) {
        return {
          error: 'sku_missing',
          message: 'В подписанных данных покупки отсутствует product.id',
        }
      }
      if (actualSkuId !== expectedSkuId) {
        return {
          error: 'sku_mismatch',
          message: `SKU в покупке (${actualSkuId}) не совпадает с запрошенным (${expectedSkuId})`,
        }
      }
    }
    return null
  }

  if (platformType === 'vk') {
    // VK: stub — fail-closed до интеграции VK Payments
    if (isProduction) {
      return { error: 'not_implemented', message: 'VK-платежи ещё не реализованы' }
    }
    return null
  }

  if (platformType === 'standalone') {
    // Standalone: покупки доступны только в dev-режиме
    if (isProduction) {
      return { error: 'forbidden', message: 'Standalone-покупки недоступны в production' }
    }
    return null
  }

  // Fail-closed: неизвестная или отсутствующая платформа — отклоняем
  return { error: 'forbidden', message: 'Платежи недоступны для данной платформы' }
}

// ---------------------------------------------------------------------------
// POST /shop/buy-shards — покупка осколков за платформенную валюту
// ---------------------------------------------------------------------------

router.post('/shop/buy-shards', async (req: Request, res: Response) => {
  try {
    const authReq = req as AuthRequest
    const profileId = authReq.profileId
    const platformType = authReq.platformType

    const { skuId, platformTxId, signature } = req.body as {
      skuId?: string
      platformTxId?: string
      signature?: string
    }
    if (!skuId || !platformTxId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поля skuId и platformTxId обязательны',
      })
    }

    // Верификация платежа через платформенный SDK
    const paymentError = verifyPlatformPayment(platformType, platformTxId, signature, skuId)
    if (paymentError) {
      return res.status(403).json(paymentError)
    }

    const result = await shopService.buyShards(profileId, skuId, platformTxId)

    // Обновляем активность при покупке осколков (GDD 9.7) — best-effort
    try {
      await eggProfileService.touchActivity(profileId)
    } catch (activityErr) {
      console.error('[surprise/shop/buy-shards] Ошибка обновления активности (не фатально):', activityErr)
    }

    return res.json(result)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ошибка покупки осколков'
    // Бизнес-ошибки (unknown SKU, replay) → 400, остальное → 500
    if (message.includes('Неизвестный SKU') || message.includes('Токен платежа уже использован')) {
      return res.status(400).json({ error: 'validation_error', message })
    }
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
    const profileId = (req as AuthRequest).profileId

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

    const result = await shopService.buyItem(profileId, itemId, idempotencyKey)

    // Обновляем активность при покупке товара (GDD 9.7) — best-effort
    try {
      await eggProfileService.touchActivity(profileId)
    } catch (activityErr) {
      console.error('[surprise/shop/buy-item] Ошибка обновления активности (не фатально):', activityErr)
    }

    return res.json(result)
  } catch (err) {
    // Бизнес-ошибки → 400 с типизированным кодом
    if (err instanceof Error) {
      const msg = err.message
      if (msg.startsWith('Неизвестный товар:')) {
        return res.status(400).json({ error: 'unknown_item', message: msg })
      }
      if (msg === 'Недостаточно осколков') {
        return res.status(400).json({ error: 'insufficient_shards', message: msg })
      }
    }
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
    const authReq = req as AuthRequest
    const profileId = authReq.profileId
    const platformType = authReq.platformType

    const { skuId, platformTxId, signature } = req.body as {
      skuId?: string
      platformTxId?: string
      signature?: string
    }
    if (!skuId || !platformTxId) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поля skuId и platformTxId обязательны',
      })
    }

    // Верификация платежа через платформенный SDK
    const paymentError = verifyPlatformPayment(platformType, platformTxId, signature, skuId)
    if (paymentError) {
      return res.status(403).json(paymentError)
    }

    // durationHours определяется серверным каталогом (ShopService ищет SKU в vipPackages)
    await shopService.buyVip(profileId, skuId, platformTxId)

    // Обновляем активность при покупке VIP (GDD 9.7) — best-effort
    try {
      await eggProfileService.touchActivity(profileId)
    } catch (activityErr) {
      console.error('[surprise/shop/buy-vip] Ошибка обновления активности (не фатально):', activityErr)
    }

    return res.json({ success: true })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ошибка покупки VIP'
    // Бизнес-ошибки (unknown SKU, replay) → 400, остальное → 500
    if (message.includes('Неизвестный VIP SKU') || message.includes('Токен платежа уже использован')) {
      return res.status(400).json({ error: 'validation_error', message })
    }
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
    const profileId = (req as AuthRequest).profileId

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

    // Валидация типа награды: loss_reduce не является claimable-наградой,
    // она применяется автоматически во время боя (GDD 9.6)
    const validTypes = ['ticket', 'mass_restore'] as const
    if (!validTypes.includes(rewardType as typeof validTypes[number])) {
      return res.status(400).json({
        error: 'validation_error',
        message: `Недопустимый тип награды: ${rewardType}. loss_reduce применяется во время боя, не через rewarded/claim`,
      })
    }

    // Атомарная проверка idempotencyKey через setIfAbsent (Architecture 4.2).
    // Для single-process архитектуры это гарантирует, что два параллельных
    // запроса с одним ключом не пройдут оба: первый резервирует ключ,
    // второй получает кэшированный результат.
    if (idempotencyKey) {
      // Ключ привязан к profileId для изоляции между пользователями
      const cacheKey = `rewardedClaim:${profileId}:${idempotencyKey}`
      const reserved = cache.setIfAbsent(cacheKey, 'pending', 86_400_000) // 24 часа TTL
      if (!reserved) {
        // Ключ уже существует — возвращаем кэшированный результат
        const cached = cache.get<{ success: boolean }>(cacheKey)
        if (cached && typeof cached === 'object') {
          return res.json(cached)
        }
        // Запрос ещё обрабатывается — не возвращаем success до завершения
        return res.status(409).json({
          error: 'in_progress',
          message: 'Запрос обрабатывается, повторите позже',
        })
      }
    }

    // platformAdSignature обязательна — доказательство просмотра рекламы
    // В production без подписи — отклоняем (защита от прямых API-вызовов)
    // TODO: криптографическая верификация подписи через Yandex/VK SDK
    const isProduction = process.env.NODE_ENV === 'production'
    if (!platformAdSignature && isProduction) {
      return res.status(403).json({
        error: 'ad_signature_required',
        message: 'Необходимо доказательство просмотра рекламы',
      })
    }

    const result = await rewardedAdService.claimReward(
      profileId,
      rewardType as 'ticket' | 'mass_restore',
      runtimeConfig.economy.maxRewardedAdsPerDay,
    )

    const resolvedCacheKey = idempotencyKey ? `rewardedClaim:${profileId}:${idempotencyKey}` : null

    if (!result.success) {
      // Удаляем зарезервированный ключ, чтобы повторная попытка прошла
      if (resolvedCacheKey) {
        cache.delete(resolvedCacheKey)
      }
      return res.status(400).json({
        error: result.error ?? 'claim_failed',
        message: result.error === 'daily_limit'
          ? 'Дневной лимит рекламных видео исчерпан'
          : 'Не удалось получить награду',
      })
    }

    // Обновляем ключ идемпотентности финальным результатом (TTL 24 часа)
    if (resolvedCacheKey) {
      cache.set(resolvedCacheKey, { success: true }, 86_400_000)
    }

    return res.json({ success: true })
  } catch (err) {
    console.error('[surprise/rewarded/claim] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка получения награды за рекламу',
    })
  }
})

// ---------------------------------------------------------------------------
// GET /collection — коллекция фигурок игрока
// ---------------------------------------------------------------------------

router.get('/collection', async (req: Request, res: Response) => {
  try {
    const profileId = (req as AuthRequest).profileId

    // Загружаем фигурки и статистику параллельно
    const [items, stats] = await Promise.all([
      collectionService.getCollection(profileId),
      collectionService.getCollectionStats(profileId),
    ])

    return res.json({ items, stats })
  } catch (err) {
    console.error('[surprise/collection] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка получения коллекции',
    })
  }
})

export default router
