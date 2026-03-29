// ============================================================================
// Верификация платежей Яндекс Игр
// Формат подписи SDK: "<base64-hmac>.<base64-json-payload>"
// Документация: https://yandex.ru/dev/games/doc/ru/sdk/sdk-purchases
// Паттерн: fail-closed в production, passthrough в dev без секрета.
// ============================================================================

import crypto from 'crypto'

/** Данные покупки из payload подписи Яндекс Игр */
export interface YandexPurchaseData {
  token?: string
  status?: string
  product?: {
    id?: string
    title?: string
    price?: { code?: string; value?: string }
  }
}

export interface PaymentVerifyResult {
  valid: boolean
  purchaseToken: string | null
  /** Данные покупки, извлечённые из подписанного payload */
  purchaseData?: YandexPurchaseData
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
   * Верификация подписи покупки Яндекс Игр.
   *
   * Формат signature: "<base64-hmac>.<base64-json-payload>"
   * Верификация: HMAC-SHA256(decoded_payload, appSecret) → base64 === sign_part
   *
   * В production без секрета — отклоняет (fail-closed).
   * В dev без секрета — passthrough (для StandaloneAdapter).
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

    // Разбираем формат "<base64-sign>.<base64-payload>"
    const dotIndex = signature.indexOf('.')
    if (dotIndex === -1) {
      return { valid: false, purchaseToken: null, error: 'Некорректный формат подписи (нет разделителя)' }
    }

    const signPart = signature.substring(0, dotIndex)
    const dataPart = signature.substring(dotIndex + 1)

    if (!signPart || !dataPart) {
      return { valid: false, purchaseToken: null, error: 'Некорректный формат подписи (пустые части)' }
    }

    // Декодируем payload и вычисляем HMAC-SHA256 от исходных байт JSON
    let payloadBuffer: Buffer
    let decodedPayload: string
    try {
      payloadBuffer = Buffer.from(dataPart, 'base64')
      decodedPayload = payloadBuffer.toString('utf8')
    } catch {
      return { valid: false, purchaseToken: null, error: 'Некорректный base64 в payload подписи' }
    }

    const expectedSign = crypto
      .createHmac('sha256', this.appSecret)
      .update(payloadBuffer)
      .digest('base64')

    if (!timingSafeCompare(signPart, expectedSign)) {
      return { valid: false, purchaseToken: null, error: 'Неверная подпись платежа' }
    }

    // Извлекаем данные покупки из payload
    let purchaseData: YandexPurchaseData | undefined
    try {
      const parsed = JSON.parse(decodedPayload)
      purchaseData = parsed.data as YandexPurchaseData
    } catch {
      // Подпись верна, но payload не парсится — пропускаем (не критично)
    }

    // Проверяем что token в подписанном payload совпадает с purchaseToken из запроса
    // Это предотвращает переиспользование одной подписи с разными purchaseToken
    if (purchaseData?.token && purchaseData.token !== purchaseToken) {
      return { valid: false, purchaseToken: null, error: 'purchaseToken не совпадает с token в подписи' }
    }

    return { valid: true, purchaseToken, purchaseData }
  }
}

export const yandexPaymentVerifier = new YandexPaymentVerifier()
