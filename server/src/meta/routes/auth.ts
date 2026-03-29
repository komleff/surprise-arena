// ============================================================================
// Маршруты аутентификации — гостевой вход и платформенная авторизация
// ============================================================================

import { Router, Request, Response } from 'express'
import { v4 as uuid } from 'uuid'
import jwt from 'jsonwebtoken'
import { eggProfileService } from '../services/EggProfileService'
import { yandexVerifier } from '../platform/YandexVerifier'
import { vkVerifier } from '../platform/VKVerifier'

const router = Router()

/** Секрет JWT — в production обязателен через переменную окружения */
const JWT_SECRET = process.env.JWT_SECRET || (
  process.env.NODE_ENV === 'production'
    ? (() => { throw new Error('JWT_SECRET обязателен в production') })()
    : 'surprise-arena-dev-secret'
)

/** Время жизни токена (7 дней) */
const TOKEN_EXPIRY = '7d'

// ---------------------------------------------------------------------------
// POST /guest — создание гостевого профиля
// ---------------------------------------------------------------------------

router.post('/guest', async (req: Request, res: Response) => {
  try {
    const { displayName } = req.body as { displayName?: string }

    // Генерируем гостевой идентификатор
    const guestId = uuid()
    const name = displayName || `Гость_${guestId.slice(0, 6)}`

    // Создаём профиль через EggProfileService
    const profile = await eggProfileService.create({
      platformId: guestId,
      platformType: 'guest',
      displayName: name,
      guestId,
    })

    // Генерируем JWT-токен с profileId
    const token = jwt.sign(
      { profileId: profile.id, platformType: 'standalone', guestId, type: 'guest' },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRY },
    )

    return res.status(201).json({
      profile: {
        id: profile.id,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl ?? undefined,
        weight: profile.weight,
        league: profile.league,
      },
      token,
      guestId,
    })
  } catch (err) {
    console.error('[auth/guest] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка создания гостевого профиля',
    })
  }
})

// ---------------------------------------------------------------------------
// POST /platform — авторизация через платформу (Yandex, VK, OK)
// ---------------------------------------------------------------------------

router.post('/platform', async (req: Request, res: Response) => {
  try {
    const { platformType, platformToken, displayName, avatarUrl, signature } =
      req.body as {
        platformType?: string
        platformToken?: string
        displayName?: string
        avatarUrl?: string
        signature?: string
      }

    if (!platformType || !platformToken) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'Поля platformType и platformToken обязательны',
      })
    }

    // Допустимые платформы
    const validPlatforms = ['yandex', 'vk', 'ok', 'standalone']
    if (!validPlatforms.includes(platformType)) {
      return res.status(400).json({
        error: 'validation_error',
        message: `Недопустимая платформа: ${platformType}. Допустимые: ${validPlatforms.join(', ')}`,
      })
    }

    // Валидация: platformToken должен быть непустой строкой
    if (typeof platformToken !== 'string' || platformToken.trim().length === 0) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'platformToken должен быть непустой строкой',
      })
    }

    // Платформенная верификация токена
    const isProduction = process.env.NODE_ENV === 'production'
    let platformId: string
    let verifiedName: string | null = null

    if (platformType === 'standalone') {
      // Standalone разрешён только в dev-окружении
      if (isProduction) {
        return res.status(403).json({
          error: 'forbidden',
          message: 'Standalone-платформа недоступна в production',
        })
      }
      platformId = platformToken
    } else if (platformType === 'yandex') {
      // Верификация через Yandex Games
      const result = yandexVerifier.verify(platformToken, signature)
      if (!result.valid) {
        return res.status(401).json({
          error: 'auth_error',
          message: result.error || 'Ошибка верификации Яндекс',
        })
      }
      // Предупреждение: в dev-режиме верификация Яндекс могла пройти без проверки подписи
      if (!isProduction && !process.env.YANDEX_CLIENT_SECRET && !process.env.YANDEX_APP_SECRET) {
        console.warn(
          `[auth/platform] DEV-режим: токен yandex принят без проверки подписи (YANDEX_CLIENT_SECRET не задан)`,
        )
      }
      platformId = result.playerId!
      verifiedName = result.playerName
    } else if (platformType === 'vk') {
      // Верификация через VK launch params
      const result = vkVerifier.verify(platformToken)
      if (!result.valid) {
        return res.status(401).json({
          error: 'auth_error',
          message: result.error || 'Ошибка верификации VK',
        })
      }
      // Предупреждение: в dev-режиме верификация VK могла пройти без проверки подписи
      if (!isProduction && !process.env.VK_CLIENT_SECRET) {
        console.warn(
          `[auth/platform] DEV-режим: токен vk принят без проверки подписи (VK_CLIENT_SECRET не задан)`,
        )
      }
      platformId = result.userId!
    } else {
      // Прочие платформы (ok и др.) — ещё не реализованы
      if (isProduction) {
        return res.status(501).json({
          error: 'not_implemented',
          message: `Верификация платформы ${platformType} не реализована`,
        })
      }
      console.warn(
        `[auth/platform] DEV-режим: токен ${platformType} принят без верификации`,
      )
      platformId = platformToken
    }

    // Проверяем существующий профиль
    let profile = await eggProfileService.getByPlatform(
      platformType,
      platformId,
    )

    if (!profile) {
      // Создаём новый профиль
      const name = displayName || verifiedName || `Игрок_${platformId.slice(0, 6)}`
      profile = await eggProfileService.create({
        platformId,
        platformType,
        displayName: name,
        avatarUrl,
      })
    }

    // Обновляем время активности
    await eggProfileService.touchActivity(profile.id)

    // Генерируем JWT
    const token = jwt.sign(
      { profileId: profile.id, platformType, type: 'platform' },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRY },
    )

    return res.json({
      profile: {
        id: profile.id,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl ?? undefined,
        weight: profile.weight,
        league: profile.league,
      },
      token,
    })
  } catch (err) {
    console.error('[auth/platform] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка платформенной авторизации',
    })
  }
})

// ---------------------------------------------------------------------------
// GET /me — проверка токена и возврат профиля
// ---------------------------------------------------------------------------

router.get('/me', async (req: Request, res: Response) => {
  try {
    // Извлекаем токен из заголовка Authorization
    const authHeader = req.headers.authorization
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'unauthorized',
        message: 'Токен авторизации не предоставлен',
      })
    }

    const token = authHeader.slice(7)

    // Верифицируем JWT
    let payload: jwt.JwtPayload
    try {
      payload = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload
    } catch {
      return res.status(401).json({
        error: 'unauthorized',
        message: 'Недействительный или истёкший токен',
      })
    }

    const profileId = payload.profileId as string | undefined
    if (!profileId) {
      return res.status(401).json({
        error: 'unauthorized',
        message: 'Некорректный токен: отсутствует profileId',
      })
    }

    // Загружаем профиль из БД
    const profile = await eggProfileService.getById(profileId)
    if (!profile) {
      return res.status(401).json({
        error: 'unauthorized',
        message: 'Профиль не найден',
      })
    }

    // Обновляем время последней активности
    await eggProfileService.touchActivity(profile.id)

    return res.json({
      profile: {
        id: profile.id,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl ?? undefined,
        weight: profile.weight,
        league: profile.league,
      },
    })
  } catch (err) {
    console.error('[auth/me] Ошибка:', err)
    return res.status(500).json({
      error: 'internal_error',
      message: 'Ошибка проверки токена',
    })
  }
})

export default router
