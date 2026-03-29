// Middleware JWT-аутентификации — извлекает profileId из Bearer-токена.
// Все защищённые маршруты используют этот middleware вместо заголовка x-profile-id.

import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || (
  process.env.NODE_ENV === 'production'
    ? (() => { throw new Error('JWT_SECRET обязателен в production') })()
    : 'surprise-arena-dev-secret'
)

/** Расширенный Request с profileId и platformType из JWT */
export interface AuthRequest extends Request {
  profileId: string
  platformType?: string
}

/**
 * Middleware для проверки JWT-токена.
 * Извлекает Bearer-токен из заголовка Authorization,
 * верифицирует его и устанавливает req.profileId.
 * Возвращает 401 при отсутствии или невалидном токене.
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'unauthorized', message: 'Токен не предоставлен' })
    return
  }

  const token = authHeader.slice(7)
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { profileId: string; platformType?: string }
    ;(req as AuthRequest).profileId = payload.profileId
    ;(req as AuthRequest).platformType = payload.platformType
    next()
  } catch {
    res.status(401).json({ error: 'unauthorized', message: 'Невалидный токен' })
  }
}
