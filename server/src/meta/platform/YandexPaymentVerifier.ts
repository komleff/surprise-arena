// ============================================================================
// Верификация платежей Яндекс Игр
// Проверяет подпись purchaseToken, полученную от клиента через SDK.
// Паттерн: fail-closed в production, passthrough в dev без секрета.
// ============================================================================

import crypto from 'crypto'

export interface PaymentVerifyResult {
  valid: boolean
  purchaseToken: string | null
  error?: string
}

/**
 * Timing-safe сравнение строк для защиты от атак по времени.
 */
function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) {
    // Потребляем время для защиты от timing-атак на длину
    crypto.timingSafeEqual(bufA, bufA)
    return false
  }
  return crypto.timingSafeEqual(bufA, bufB)
}

export class YandexPaymentVerifier {
  private appSecret: string | null

  constructor() {
    this.appSecret = process.env.YANDEX_CLIENT_SECRET || process.env.YANDEX_APP_SECRET || null
  }

  /**
   * Верификация платежа Яндекс Игр.
   * В production: проверяет HMAC-SHA256 подпись purchaseToken. Без секрета — отклоняет.
   * В dev без секрета: passthrough (для StandaloneAdapter).
   */
  verify(purchaseToken: string, signature: string): PaymentVerifyResult {
    const isProduction = process.env.NODE_ENV === 'production'

    // Пустой purchaseToken — всегда отклоняем
    if (!purchaseToken || purchaseToken.trim().length === 0) {
      return { valid: false, purchaseToken: null, error: 'Пустой purchaseToken' }
    }

    // Fail-closed: в production без секрета — отклоняем
    if (!this.appSecret && isProduction) {
      return { valid: false, purchaseToken: null, error: 'Секрет платформы не настроен' }
    }

    // Dev без секрета — passthrough
    if (!this.appSecret) {
      console.warn('[YandexPaymentVerifier] Секрет не настроен — passthrough (dev)')
      return { valid: true, purchaseToken }
    }

    // Подпись обязательна при наличии секрета
    if (!signature || signature.trim().length === 0) {
      return { valid: false, purchaseToken: null, error: 'Подпись обязательна' }
    }

    // HMAC-SHA256 верификация
    const expectedSign = crypto
      .createHmac('sha256', this.appSecret)
      .update(purchaseToken)
      .digest('hex')

    if (!timingSafeCompare(signature, expectedSign)) {
      return { valid: false, purchaseToken: null, error: 'Неверная подпись платежа' }
    }

    return { valid: true, purchaseToken }
  }
}

export const yandexPaymentVerifier = new YandexPaymentVerifier()
