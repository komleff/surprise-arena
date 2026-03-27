// ============================================================================
// Тесты YandexVerifier — верификация данных игрока Яндекс Игр
// ============================================================================

import crypto from 'crypto'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { YandexVerifier } from './YandexVerifier'

// ---------------------------------------------------------------------------
// Хелпер: генерация HMAC-подписи для токена
// ---------------------------------------------------------------------------

function buildSignature(token: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(token)
    .digest('hex')
}

// ---------------------------------------------------------------------------
// Тесты
// ---------------------------------------------------------------------------

const TEST_SECRET = 'test-yandex-app-secret-xyz789'

describe('YandexVerifier', () => {
  let originalEnv: NodeJS.ProcessEnv

  beforeEach(() => {
    originalEnv = { ...process.env }
    delete process.env.YANDEX_APP_SECRET
    delete process.env.YANDEX_CLIENT_SECRET
  })

  afterEach(() => {
    process.env = originalEnv
  })

  it('принимает токен с корректной HMAC-подписью', () => {
    process.env.YANDEX_APP_SECRET = TEST_SECRET
    const verifier = new YandexVerifier()

    const token = 'player123:Игрок'
    const signature = buildSignature(token, TEST_SECRET)

    const result = verifier.verify(token, signature)
    expect(result.valid).toBe(true)
    expect(result.playerId).toBe('player123')
    expect(result.playerName).toBe('Игрок')
    expect(result.error).toBeUndefined()
  })

  it('отклоняет токен с неверной HMAC-подписью', () => {
    process.env.YANDEX_APP_SECRET = TEST_SECRET
    const verifier = new YandexVerifier()

    const token = 'player123:Игрок'
    const wrongSignature = buildSignature(token, 'wrong-secret')

    const result = verifier.verify(token, wrongSignature)
    expect(result.valid).toBe(false)
    expect(result.playerId).toBeNull()
    expect(result.error).toBe('Неверная подпись Яндекс')
  })

  it('отклоняет токен без `:` в production с секретом (fail-closed)', () => {
    process.env.YANDEX_APP_SECRET = TEST_SECRET
    process.env.NODE_ENV = 'production'
    const verifier = new YandexVerifier()

    const result = verifier.verify('simplePlayerId')
    expect(result.valid).toBe(false)
    expect(result.playerId).toBeNull()
    expect(result.error).toBe('Некорректный формат токена')
  })

  it('принимает токен без `:` в dev-режиме без секрета (passthrough)', () => {
    process.env.NODE_ENV = 'development'
    // Секрет не задан
    const verifier = new YandexVerifier()

    const result = verifier.verify('devPlayerId')
    expect(result.valid).toBe(true)
    expect(result.playerId).toBe('devPlayerId')
    expect(result.playerName).toBeNull()
  })

  it('отклоняет в production без секрета (fail-closed)', () => {
    process.env.NODE_ENV = 'production'
    // Секрет не задан
    const verifier = new YandexVerifier()

    const result = verifier.verify('player123:Игрок')
    expect(result.valid).toBe(false)
    expect(result.playerId).toBeNull()
    expect(result.error).toBe('Секрет платформы не настроен')
  })

  it('принимает токен в dev-режиме без секрета (passthrough)', () => {
    process.env.NODE_ENV = 'development'
    // Секрет не задан
    const verifier = new YandexVerifier()

    const result = verifier.verify('player123:Игрок')
    expect(result.valid).toBe(true)
    expect(result.playerId).toBe('player123')
    expect(result.playerName).toBe('Игрок')
  })

  it('отклоняет пустой токен', () => {
    const verifier = new YandexVerifier()

    const result = verifier.verify('')
    expect(result.valid).toBe(false)
    expect(result.playerId).toBeNull()
    expect(result.error).toBe('Пустой токен')
  })

  it('поддерживает YANDEX_CLIENT_SECRET как альтернативу YANDEX_APP_SECRET', () => {
    process.env.YANDEX_CLIENT_SECRET = TEST_SECRET
    const verifier = new YandexVerifier()

    const token = 'player456:Тест'
    const signature = buildSignature(token, TEST_SECRET)

    const result = verifier.verify(token, signature)
    expect(result.valid).toBe(true)
    expect(result.playerId).toBe('player456')
    expect(result.playerName).toBe('Тест')
  })
})
