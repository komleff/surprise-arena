// ============================================================================
// Верификация VK launch params
// ============================================================================

import crypto from 'crypto'

export interface VKVerifyResult {
  valid: boolean
  userId: string | null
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

export class VKVerifier {
  private clientSecret: string | null

  constructor() {
    this.clientSecret = process.env.VK_CLIENT_SECRET || null
  }

  /**
   * Верификация VK launch params.
   * Проверяет HMAC-SHA256 подпись параметров запуска VK Mini Apps.
   * В production без секрета — отклоняет (fail-closed).
   */
  verify(platformToken: string): VKVerifyResult {
    const isProduction = process.env.NODE_ENV === 'production'

    // Fail-closed: в production без секрета — отклоняем
    if (!this.clientSecret && isProduction) {
      return { valid: false, userId: null, error: 'Секрет платформы не настроен' }
    }

    // platformToken может быть:
    // 1. URL query string с launch params (vk_user_id=123&vk_app_id=456&sign=abc)
    // 2. Просто userId (dev mode)

    // Пробуем распарсить как query string
    const params = new URLSearchParams(platformToken)
    const vkUserId = params.get('vk_user_id')
    const sign = params.get('sign')

    if (!vkUserId) {
      // Не query string — пробуем как простой userId (dev mode)
      if (platformToken.length > 0 && !platformToken.includes('=')) {
        if (isProduction) {
          return { valid: false, userId: null, error: 'Launch params обязательны в production' }
        }
        return { valid: true, userId: platformToken }
      }
      return { valid: false, userId: null, error: 'vk_user_id отсутствует' }
    }

    // Есть launch params — верифицируем подпись
    if (this.clientSecret && sign) {
      // Собираем параметры начинающиеся с vk_, сортируем, формируем строку
      const vkParams: [string, string][] = []
      params.forEach((value, key) => {
        if (key.startsWith('vk_')) {
          vkParams.push([key, value])
        }
      })
      vkParams.sort((a, b) => a[0].localeCompare(b[0]))

      const queryString = vkParams
        .map(([k, v]) => `${k}=${v}`)
        .join('&')

      const expectedSign = crypto
        .createHmac('sha256', this.clientSecret)
        .update(queryString)
        .digest('base64url')

      // Timing-safe сравнение подписей
      if (!timingSafeCompare(sign, expectedSign)) {
        return { valid: false, userId: null, error: 'Неверная подпись VK' }
      }
    } else if (this.clientSecret && !sign) {
      if (isProduction) {
        return { valid: false, userId: null, error: 'Подпись обязательна в production' }
      }
    }

    return { valid: true, userId: vkUserId }
  }
}

export const vkVerifier = new VKVerifier()
