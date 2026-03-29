import { describe, it, expect, beforeEach, vi } from 'vitest'
import crypto from 'crypto'

// Сохраняем оригинальные env vars
const originalEnv = { ...process.env }

describe('YandexPaymentVerifier', () => {
  beforeEach(() => {
    // Сбрасываем env перед каждым тестом
    process.env = { ...originalEnv }
    delete process.env.YANDEX_CLIENT_SECRET
    delete process.env.YANDEX_APP_SECRET
    vi.resetModules()
  })

  async function loadVerifier() {
    const mod = await import('./YandexPaymentVerifier')
    return new mod.YandexPaymentVerifier()
  }

  function makeSignature(purchaseToken: string, secret: string): string {
    return crypto.createHmac('sha256', secret).update(purchaseToken).digest('hex')
  }

  it('принимает purchaseToken с корректной HMAC-подписью', async () => {
    process.env.YANDEX_CLIENT_SECRET = 'test-secret-123'
    const verifier = await loadVerifier()

    const token = 'purchase_token_abc123'
    const sig = makeSignature(token, 'test-secret-123')

    const result = verifier.verify(token, sig)
    expect(result.valid).toBe(true)
    expect(result.purchaseToken).toBe(token)
  })

  it('отклоняет purchaseToken с неверной подписью', async () => {
    process.env.YANDEX_CLIENT_SECRET = 'test-secret-123'
    const verifier = await loadVerifier()

    const result = verifier.verify('purchase_token_abc123', 'invalid-signature')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('подпись')
  })

  it('отклоняет в production без секрета (fail-closed)', async () => {
    process.env.NODE_ENV = 'production'
    const verifier = await loadVerifier()

    const result = verifier.verify('purchase_token_abc123', 'any-signature')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('не настроен')
  })

  it('пропускает в dev без секрета (passthrough)', async () => {
    process.env.NODE_ENV = 'development'
    const verifier = await loadVerifier()

    const result = verifier.verify('purchase_token_abc123', 'any-signature')
    expect(result.valid).toBe(true)
    expect(result.purchaseToken).toBe('purchase_token_abc123')
  })

  it('отклоняет пустой purchaseToken', async () => {
    const verifier = await loadVerifier()

    const result = verifier.verify('', 'any-signature')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('Пустой')
  })

  it('отклоняет пустую подпись при наличии секрета', async () => {
    process.env.YANDEX_CLIENT_SECRET = 'test-secret-123'
    const verifier = await loadVerifier()

    const result = verifier.verify('purchase_token_abc123', '')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('обязательна')
  })

  it('поддерживает YANDEX_APP_SECRET как альтернативное имя', async () => {
    process.env.YANDEX_APP_SECRET = 'alt-secret-456'
    const verifier = await loadVerifier()

    const token = 'purchase_token_xyz'
    const sig = makeSignature(token, 'alt-secret-456')

    const result = verifier.verify(token, sig)
    expect(result.valid).toBe(true)
  })
})
