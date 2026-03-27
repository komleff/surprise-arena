// ============================================================================
// Верификация VK launch params
// ============================================================================

import crypto from 'crypto'

export interface VKVerifyResult {
  valid: boolean
  userId: string | null
  error?: string
}

export class VKVerifier {
  private clientSecret: string | null

  constructor() {
    this.clientSecret = process.env.VK_CLIENT_SECRET || null
  }

  /**
   * Верификация VK launch params.
   * Проверяет HMAC-SHA256 подпись параметров запуска VK Mini Apps.
   */
  verify(platformToken: string): VKVerifyResult {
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
        if (process.env.NODE_ENV === 'production') {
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

      if (sign !== expectedSign) {
        return { valid: false, userId: null, error: 'Неверная подпись VK' }
      }
    } else if (this.clientSecret && !sign) {
      if (process.env.NODE_ENV === 'production') {
        return { valid: false, userId: null, error: 'Подпись обязательна в production' }
      }
    }

    return { valid: true, userId: vkUserId }
  }
}

export const vkVerifier = new VKVerifier()
