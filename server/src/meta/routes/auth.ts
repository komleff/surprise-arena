// ============================================================================
// Маршруты аутентификации — гостевой вход и платформенная авторизация
// ============================================================================

import { Router, Request, Response } from 'express'
import { v4 as uuid } from 'uuid'
import jwt from 'jsonwebtoken'
import { eggProfileService } from '../services/EggProfileService'

const router = Router()

/** Секрет JWT — в продакшене должен быть в переменных окружения */
const JWT_SECRET = process.env.JWT_SECRET || 'surprise-arena-dev-secret'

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
      { profileId: profile.id, guestId, type: 'guest' },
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
    const { platformType, platformToken, displayName, avatarUrl } =
      req.body as {
        platformType?: string
        platformToken?: string
        displayName?: string
        avatarUrl?: string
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
    // В production — отклоняем запросы без реализованной верификации для данной платформы.
    // В development — пропускаем с предупреждением (для Standalone-тестирования).
    const isProduction = process.env.NODE_ENV === 'production'
    let platformId: string

    if (platformType === 'standalone') {
      // Standalone разрешён только в dev-окружении
      if (isProduction) {
        return res.status(403).json({
          error: 'forbidden',
          message: 'Standalone-платформа недоступна в production',
        })
      }
      platformId = platformToken
    } else if (isProduction) {
      // В production: нереализованные платформы отклоняются
      // TODO: Yandex — проверка подписи через Yandex Games Server API
      // TODO: VK — проверка HMAC launch params через VK API
      return res.status(501).json({
        error: 'not_implemented',
        message: `Верификация платформы ${platformType} не реализована`,
      })
    } else {
      // В development: принимаем с предупреждением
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
      const name = displayName || `Игрок_${platformId.slice(0, 6)}`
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
