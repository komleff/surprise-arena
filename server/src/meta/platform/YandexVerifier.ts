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

export class YandexVerifier {
  private appSecret: string | null

  constructor() {
    this.appSecret = process.env.YANDEX_APP_SECRET || null
  }

  /**
   * Верификация данных игрока Яндекс Игр.
   * В production: проверяет подпись payload.
   * Без секрета: извлекает playerId из токена (dev-режим).
   */
  verify(platformToken: string, signature?: string): YandexVerifyResult {
    // Извлекаем playerId из формата "playerId:playerName"
    const colonIndex = platformToken.indexOf(':')
    if (colonIndex === -1) {
      // Токен без разделителя — считаем целиком как playerId
      return { valid: true, playerId: platformToken, playerName: null }
    }

    const playerId = platformToken.substring(0, colonIndex)
    const playerName = platformToken.substring(colonIndex + 1)

    if (!playerId || playerId.length === 0) {
      return { valid: false, playerId: null, playerName: null, error: 'Пустой playerId' }
    }

    // Если есть секрет и подпись — верифицируем
    if (this.appSecret && signature) {
      const expectedSign = crypto
        .createHmac('sha256', this.appSecret)
        .update(platformToken)
        .digest('hex')

      if (signature !== expectedSign) {
        return { valid: false, playerId: null, playerName: null, error: 'Неверная подпись Яндекс' }
      }
    } else if (this.appSecret && !signature) {
      // Секрет есть, но подпись не передана — в production это ошибка
      if (process.env.NODE_ENV === 'production') {
        return { valid: false, playerId: null, playerName: null, error: 'Подпись обязательна в production' }
      }
    }

    return { valid: true, playerId, playerName }
  }
}

export const yandexVerifier = new YandexVerifier()
