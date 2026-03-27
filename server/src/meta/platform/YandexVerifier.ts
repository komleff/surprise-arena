// ============================================================================
// Верификация данных игрока Яндекс Игр
// ============================================================================

import crypto from 'crypto'

export interface YandexVerifyResult {
  valid: boolean
  playerId: string | null
  playerName: string | null
  error?: string
}

/**
 * Timing-safe сравнение строк для защиты от атак по времени.
 * Используется при сравнении HMAC-подписей.
 */
function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export class YandexVerifier {
  private appSecret: string | null

  constructor() {
    // Поддержка обоих имён переменных окружения для обратной совместимости
    this.appSecret = process.env.YANDEX_CLIENT_SECRET || process.env.YANDEX_APP_SECRET || null
  }

  /**
   * Верификация данных игрока Яндекс Игр.
   * В production: проверяет подпись payload. Без секрета — отклоняет (fail-closed).
   * В dev без секрета: извлекает playerId из токена (passthrough).
   */
  verify(platformToken: string, signature?: string): YandexVerifyResult {
    const isProduction = process.env.NODE_ENV === 'production'

    // Пустой токен — всегда отклоняем
    if (!platformToken || platformToken.trim().length === 0) {
      return { valid: false, playerId: null, playerName: null, error: 'Пустой токен' }
    }

    // Fail-closed: в production без секрета — отклоняем
    if (!this.appSecret && isProduction) {
      return { valid: false, playerId: null, playerName: null, error: 'Секрет платформы не настроен' }
    }

    // Извлекаем playerId из формата "playerId:playerName"
    const colonIndex = platformToken.indexOf(':')

    if (colonIndex === -1) {
      // Токен без разделителя `:`:
      // В production с секретом — отклоняем (нельзя обойти проверку подписи)
      if (this.appSecret) {
        return { valid: false, playerId: null, playerName: null, error: 'Некорректный формат токена' }
      }
      // В dev без секрета — passthrough, считаем целиком как playerId
      return { valid: true, playerId: platformToken, playerName: null }
    }

    const playerId = platformToken.substring(0, colonIndex)
    const playerName = platformToken.substring(colonIndex + 1)

    if (!playerId || playerId.length === 0) {
      return { valid: false, playerId: null, playerName: null, error: 'Пустой playerId' }
    }

    // Если есть секрет и подпись — верифицируем с timing-safe сравнением
    if (this.appSecret && signature) {
      const expectedSign = crypto
        .createHmac('sha256', this.appSecret)
        .update(platformToken)
        .digest('hex')

      if (!timingSafeCompare(signature, expectedSign)) {
        return { valid: false, playerId: null, playerName: null, error: 'Неверная подпись Яндекс' }
      }
    } else if (this.appSecret && !signature) {
      // Секрет есть, но подпись не передана — в production это ошибка
      if (isProduction) {
        return { valid: false, playerId: null, playerName: null, error: 'Подпись обязательна в production' }
      }
    }

    return { valid: true, playerId, playerName }
  }
}

export const yandexVerifier = new YandexVerifier()
