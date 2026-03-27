// ============================================================================
// Тесты VKVerifier — верификация VK launch params
// ============================================================================

import crypto from 'crypto'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { VKVerifier } from './VKVerifier'

// ---------------------------------------------------------------------------
// Хелпер: генерация корректных VK launch params с HMAC-подписью
// ---------------------------------------------------------------------------

function buildLaunchParams(
  params: Record<string, string>,
  secret: string,
): string {
  // Собираем vk_-параметры, сортируем, формируем строку для подписи
  const vkParams = Object.entries(params)
    .filter(([key]) => key.startsWith('vk_'))
    .sort((a, b) => a[0].localeCompare(b[0]))

  const queryString = vkParams.map(([k, v]) => `${k}=${v}`).join('&')

  const sign = crypto
    .createHmac('sha256', secret)
    .update(queryString)
    .digest('base64url')

  // Формируем полный query string с подписью
  const allParams = { ...params, sign }
  return Object.entries(allParams)
    .map(([k, v]) => `${k}=${v}`)
    .join('&')
}

// ---------------------------------------------------------------------------
// Тесты
// ---------------------------------------------------------------------------

const TEST_SECRET = 'test-vk-client-secret-abc123'

describe('VKVerifier', () => {
  let originalEnv: NodeJS.ProcessEnv

  beforeEach(() => {
    originalEnv = { ...process.env }
  })

  afterEach(() => {
    process.env = originalEnv
  })

  it('принимает launch params с корректной HMAC-подписью', () => {
    process.env.VK_CLIENT_SECRET = TEST_SECRET
    const verifier = new VKVerifier()

    const token = buildLaunchParams(
      {
        vk_user_id: '12345',
        vk_app_id: '67890',
        vk_is_app_user: '1',
      },
      TEST_SECRET,
    )

    const result = verifier.verify(token)
    expect(result.valid).toBe(true)
    expect(result.userId).toBe('12345')
    expect(result.error).toBeUndefined()
  })

  it('отклоняет launch params с неверной HMAC-подписью', () => {
    process.env.VK_CLIENT_SECRET = TEST_SECRET
    const verifier = new VKVerifier()

    // Генерируем launch params с другим секретом
    const token = buildLaunchParams(
      {
        vk_user_id: '12345',
        vk_app_id: '67890',
      },
      'wrong-secret',
    )

    const result = verifier.verify(token)
    expect(result.valid).toBe(false)
    expect(result.userId).toBeNull()
    expect(result.error).toBe('Неверная подпись VK')
  })

  it('отклоняет launch params без подписи в production', () => {
    process.env.VK_CLIENT_SECRET = TEST_SECRET
    process.env.NODE_ENV = 'production'
    const verifier = new VKVerifier()

    // Launch params без sign
    const token = 'vk_user_id=12345&vk_app_id=67890'

    const result = verifier.verify(token)
    expect(result.valid).toBe(false)
    expect(result.userId).toBeNull()
    expect(result.error).toBe('Подпись обязательна в production')
  })

  it('принимает простой userId в dev-режиме', () => {
    process.env.NODE_ENV = 'development'
    // Без VK_CLIENT_SECRET
    delete process.env.VK_CLIENT_SECRET
    const verifier = new VKVerifier()

    const result = verifier.verify('user-abc-123')
    expect(result.valid).toBe(true)
    expect(result.userId).toBe('user-abc-123')
    expect(result.error).toBeUndefined()
  })

  it('отклоняет пустой токен', () => {
    delete process.env.VK_CLIENT_SECRET
    const verifier = new VKVerifier()

    const result = verifier.verify('')
    expect(result.valid).toBe(false)
    expect(result.userId).toBeNull()
    expect(result.error).toBe('vk_user_id отсутствует')
  })
})
