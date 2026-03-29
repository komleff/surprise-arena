import { describe, it, expect, beforeEach, vi } from 'vitest'
import crypto from 'crypto'

// Сохраняем оригинальные env vars
const originalEnv = { ...process.env }

describe('YandexPaymentVerifier', () => {
  beforeEach(() => {
    process.env = { ...originalEnv }
    delete process.env.YANDEX_CLIENT_SECRET
    delete process.env.YANDEX_APP_SECRET
    vi.resetModules()
  })

  async function loadVerifier() {
    const mod = await import('./YandexPaymentVerifier')
    return new mod.YandexPaymentVerifier()
  }

  /** Создаёт подпись в формате Яндекс Игр: "<base64-hmac>.<base64-payload>" */
  function makeYandexSignature(payload: object, secret: string): string {
    const jsonStr = JSON.stringify(payload)
    const dataBase64 = Buffer.from(jsonStr).toString('base64')
    const hmac = crypto.createHmac('sha256', secret).update(jsonStr).digest('base64')
    return `${hmac}.${dataBase64}`
  }

  const samplePayload = {
    algorithm: 'HMAC-SHA256',
    issuedAt: 1571233371,
    data: {
      token: 'purchase-token-123',
      status: 'waiting',
      product: { id: 'shards_s', title: 'Осколки (малый)', price: { code: 'RUR', value: '29' } },
    },
  }

  it('принимает подпись в формате Яндекс Игр (base64-hmac.base64-payload)', async () => {
    process.env.YANDEX_CLIENT_SECRET = 'test-secret-123'
    const verifier = await loadVerifier()

    const sig = makeYandexSignature(samplePayload, 'test-secret-123')
    const result = verifier.verify('purchase-token-123', sig)

    expect(result.valid).toBe(true)
    expect(result.purchaseToken).toBe('purchase-token-123')
    expect(result.purchaseData?.product?.id).toBe('shards_s')
    expect(result.purchaseData?.token).toBe('purchase-token-123')
  })

  it('отклоняет подпись с неверным секретом', async () => {
    process.env.YANDEX_CLIENT_SECRET = 'test-secret-123'
    const verifier = await loadVerifier()

    const sig = makeYandexSignature(samplePayload, 'wrong-secret')
    const result = verifier.verify('purchase-token-123', sig)

    expect(result.valid).toBe(false)
    expect(result.error).toContain('подпись')
  })

  it('отклоняет подпись без разделителя точки', async () => {
    process.env.YANDEX_CLIENT_SECRET = 'test-secret-123'
    const verifier = await loadVerifier()

    const result = verifier.verify('purchase-token-123', 'invalid-no-dot-signature')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('разделителя')
  })

  it('отклоняет в production без секрета (fail-closed)', async () => {
    process.env.NODE_ENV = 'production'
    const verifier = await loadVerifier()

    const result = verifier.verify('purchase-token-123', 'any.signature')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('не настроен')
  })

  it('пропускает в dev без секрета (passthrough)', async () => {
    process.env.NODE_ENV = 'development'
    const verifier = await loadVerifier()

    const result = verifier.verify('purchase-token-123', 'any.signature')
    expect(result.valid).toBe(true)
    expect(result.purchaseToken).toBe('purchase-token-123')
  })

  it('отклоняет пустой purchaseToken', async () => {
    const verifier = await loadVerifier()
    const result = verifier.verify('', 'any.signature')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('Пустой')
  })

  it('отклоняет пустую подпись при наличии секрета', async () => {
    process.env.YANDEX_CLIENT_SECRET = 'test-secret-123'
    const verifier = await loadVerifier()

    const result = verifier.verify('purchase-token-123', '')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('обязательна')
  })

  it('поддерживает YANDEX_APP_SECRET как альтернативное имя', async () => {
    process.env.YANDEX_APP_SECRET = 'alt-secret-456'
    const verifier = await loadVerifier()

    const sig = makeYandexSignature(samplePayload, 'alt-secret-456')
    const result = verifier.verify('purchase-token-123', sig)

    expect(result.valid).toBe(true)
  })

  it('отклоняет если purchaseToken не совпадает с data.token в payload', async () => {
    process.env.YANDEX_CLIENT_SECRET = 'test-secret-123'
    const verifier = await loadVerifier()

    // Подпись содержит token: 'purchase-token-123', но запрос приходит с другим purchaseToken
    const sig = makeYandexSignature(samplePayload, 'test-secret-123')
    const result = verifier.verify('FAKE-TOKEN-999', sig)

    expect(result.valid).toBe(false)
    expect(result.error).toContain('не совпадает')
  })

  it('извлекает product.id из подписанного payload', async () => {
    process.env.YANDEX_CLIENT_SECRET = 'test-secret-123'
    const verifier = await loadVerifier()

    const customPayload = {
      ...samplePayload,
      data: { ...samplePayload.data, product: { id: 'vip_72h', title: 'VIP 72ч' } },
    }
    const sig = makeYandexSignature(customPayload, 'test-secret-123')
    const result = verifier.verify('purchase-token-123', sig)

    expect(result.valid).toBe(true)
    expect(result.purchaseData?.product?.id).toBe('vip_72h')
  })
})
