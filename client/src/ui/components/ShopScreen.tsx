// Экран магазина — Арена Сюрпризов (TZ-Screens 3.14)
// Две вкладки: «Осколки» (пакеты + VIP) и «Товары» (билеты за осколки, сброс укрытия)

import { useEffect, useCallback } from 'preact/hooks'
import { signal } from '@preact/signals'
import { injectStyles } from '../utils/injectStyles'
import { metaClient } from '../../api/metaClient'
import { platformManager } from '../../platform/PlatformManager'
import type { ShopCatalog } from '@surprise-arena/shared'
import {
  popScreen,
  profileData,
  isLoading,
  errorMessage,
} from '../signals/gameState'

// ---------------------------------------------------------------------------
// Локальные сигналы
// ---------------------------------------------------------------------------

type ShopTab = 'shards' | 'items'
const activeTab = signal<ShopTab>('shards')
const catalog = signal<ShopCatalog | null>(null)
const catalogLoading = signal(false)

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'shop-screen-styles'

const styles = `
  .shop-screen {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0e17 0%, #111827 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 16px;
    box-sizing: border-box;
  }

  .shop-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
  }

  .shop-back-btn {
    background: none;
    border: none;
    color: #60a5fa;
    font-size: 16px;
    cursor: pointer;
    padding: 8px;
  }

  .shop-title {
    font-size: 20px;
    font-weight: 700;
    flex: 1;
  }

  .shop-balance {
    font-size: 14px;
    font-weight: 700;
    color: #fbbf24;
  }

  .shop-tabs {
    display: flex;
    gap: 0;
    margin-bottom: 16px;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .shop-tab {
    flex: 1;
    padding: 10px 0;
    border: none;
    background: rgba(255, 255, 255, 0.03);
    color: #6b7280;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: background 150ms, color 150ms;
  }

  .shop-tab.active {
    background: rgba(96, 165, 250, 0.15);
    color: #60a5fa;
  }

  .shop-items-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow-y: auto;
    padding-bottom: 60px;
  }

  .shop-item-card {
    display: flex;
    align-items: center;
    gap: 12px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    padding: 14px;
  }

  .shop-item-icon {
    font-size: 28px;
    min-width: 36px;
    text-align: center;
  }

  .shop-item-info {
    flex: 1;
  }

  .shop-item-name {
    font-size: 14px;
    font-weight: 700;
    margin-bottom: 2px;
  }

  .shop-item-desc {
    font-size: 12px;
    color: #6b7280;
  }

  .shop-item-buy-btn {
    padding: 8px 16px;
    border: none;
    border-radius: 8px;
    background: linear-gradient(135deg, #2563eb, #3b82f6);
    color: #fff;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
    transition: opacity 150ms, transform 100ms;
  }

  .shop-item-buy-btn:active {
    transform: scale(0.97);
  }

  .shop-item-buy-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    transform: none;
  }

  .shop-item-buy-btn.platform {
    background: linear-gradient(135deg, #f59e0b, #fbbf24);
    color: #111;
  }

  .shop-vip-card {
    background: linear-gradient(135deg, rgba(168, 85, 247, 0.1), rgba(168, 85, 247, 0.05));
    border: 1px solid rgba(168, 85, 247, 0.3);
    border-radius: 12px;
    padding: 16px;
    margin-top: 8px;
  }

  .shop-vip-title {
    font-size: 16px;
    font-weight: 700;
    color: #a855f7;
    margin-bottom: 6px;
  }

  .shop-vip-desc {
    font-size: 12px;
    color: #94a3b8;
    margin-bottom: 12px;
    line-height: 1.4;
  }

  .shop-section-title {
    font-size: 13px;
    font-weight: 600;
    color: #6b7280;
    text-transform: uppercase;
    margin-bottom: 8px;
    margin-top: 16px;
    letter-spacing: 0.5px;
  }

  .shop-error {
    background: rgba(220, 38, 38, 0.2);
    border: 1px solid rgba(220, 38, 38, 0.5);
    border-radius: 8px;
    padding: 12px;
    margin-bottom: 12px;
    color: #fca5a5;
    font-size: 13px;
  }
`

// Каталог загружается с сервера (server-authority)

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function ShopScreen() {
  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Загружаем каталог с сервера
  useEffect(() => {
    if (catalog.value) return
    catalogLoading.value = true
    errorMessage.value = null
    metaClient.getShopCatalog()
      .then((data) => { catalog.value = data; errorMessage.value = null })
      .catch((err) => {
        console.error('[ShopScreen] Ошибка загрузки каталога:', err)
        errorMessage.value = 'Ошибка загрузки магазина. Попробуйте позже.'
      })
      .finally(() => { catalogLoading.value = false })
  }, [])

  // Если баланс осколков = 0, открываем вкладку «Осколки» по умолчанию
  useEffect(() => {
    const balance = profileData.value?.shards.balance ?? 0
    if (balance === 0) {
      activeTab.value = 'shards'
    }
  }, [])

  // Обработчик «Назад»
  const handleBack = useCallback(() => {
    popScreen()
  }, [])

  // Обработчик переключения вкладок
  const handleTab = useCallback((tab: ShopTab) => {
    activeTab.value = tab
  }, [])

  // Обработчик покупки товара за осколки (билеты, сброс укрытия)
  const handlePurchase = useCallback(async (itemId: string) => {
    if (isLoading.value) return
    isLoading.value = true
    try {
      await metaClient.buyItem(itemId)
      const bootstrap = await metaClient.bootstrap()
      profileData.value = bootstrap
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Ошибка покупки'
    } finally {
      isLoading.value = false
    }
  }, [])

  // Обработчик покупки осколков за платформенную валюту
  const handleBuyShards = useCallback(async (skuId: string) => {
    if (isLoading.value) return
    isLoading.value = true
    try {
      const paymentAdapter = platformManager.getPaymentAdapter()
      if (!paymentAdapter) {
        errorMessage.value = 'Платежи недоступны на этой платформе'
        return
      }

      // 1. Открываем диалог оплаты через SDK платформы
      const { purchaseToken, signature, productID } = await paymentAdapter.purchase(skuId)
      // 2. Верификация + выдача на сервере (productID для привязки к SKU)
      await metaClient.buyShards(productID, purchaseToken, signature)
      // 3. Потребляем покупку на стороне платформы
      await paymentAdapter.consumePurchase(purchaseToken)
      // 4. Обновляем профиль
      const bootstrap = await metaClient.bootstrap()
      profileData.value = bootstrap
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Ошибка покупки'
    } finally {
      isLoading.value = false
    }
  }, [])

  // Обработчик покупки VIP за платформенную валюту
  const handleBuyVip = useCallback(async (skuId: string, durationHours: number) => {
    if (isLoading.value) return
    isLoading.value = true
    try {
      const paymentAdapter = platformManager.getPaymentAdapter()
      if (!paymentAdapter) {
        errorMessage.value = 'Платежи недоступны на этой платформе'
        return
      }

      // 1. Открываем диалог оплаты через SDK платформы
      const { purchaseToken, signature, productID } = await paymentAdapter.purchase(skuId)
      // 2. Верификация + выдача на сервере (productID для привязки к SKU)
      await metaClient.buyVip(productID, purchaseToken, signature, durationHours)
      // 3. Потребляем покупку на стороне платформы
      await paymentAdapter.consumePurchase(purchaseToken)
      // 4. Обновляем профиль
      const bootstrap = await metaClient.bootstrap()
      profileData.value = bootstrap
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Ошибка покупки'
    } finally {
      isLoading.value = false
    }
  }, [])

  const tab = activeTab.value
  const error = errorMessage.value
  const loading = isLoading.value
  const shardsBalance = profileData.value?.shards.balance ?? 0

  return (
    <div class="shop-screen">
      {/* Заголовок */}
      <div class="shop-header">
        <button class="shop-back-btn" onClick={handleBack}>
          ← Назад
        </button>
        <div class="shop-title">Магазин</div>
        <div class="shop-balance">💎 {shardsBalance}</div>
      </div>

      {/* Ошибка */}
      {error && (
        <div class="shop-error">{error}</div>
      )}

      {/* Вкладки */}
      <div class="shop-tabs">
        <button
          class={`shop-tab ${tab === 'shards' ? 'active' : ''}`}
          onClick={() => handleTab('shards')}
        >
          Осколки
        </button>
        <button
          class={`shop-tab ${tab === 'items' ? 'active' : ''}`}
          onClick={() => handleTab('items')}
        >
          Товары
        </button>
      </div>

      {/* Загрузка каталога */}
      {catalogLoading.value && !catalog.value && (
        <div class="shop-section-title">Загрузка каталога...</div>
      )}

      {/* Содержимое вкладки «Осколки» */}
      {catalog.value && tab === 'shards' && (
        <div class="shop-items-list">
          <div class="shop-section-title">Пакеты осколков</div>
          {catalog.value.shardPackages.map((pkg) => (
            <div key={pkg.skuId} class="shop-item-card">
              <div class="shop-item-icon">💎</div>
              <div class="shop-item-info">
                <div class="shop-item-name">{pkg.shards} осколков</div>
              </div>
              <button
                class="shop-item-buy-btn platform"
                disabled={loading}
                onClick={() => handleBuyShards(pkg.skuId)}
              >
                {pkg.price} {pkg.currency}
              </button>
            </div>
          ))}

          <div class="shop-section-title">VIP-статус</div>
          {catalog.value.vipPackages.map((pkg) => (
            <div key={pkg.skuId} class="shop-vip-card">
              <div class="shop-vip-title">
                👑 VIP на {pkg.durationHours} ч
              </div>
              <div class="shop-vip-desc">
                +15% шанс повышения редкости фигурки, ускоренная регенерация билетов
              </div>
              <button
                class="shop-item-buy-btn platform"
                disabled={loading}
                onClick={() => handleBuyVip(pkg.skuId, pkg.durationHours)}
              >
                {pkg.price} {pkg.currency}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Содержимое вкладки «Товары» */}
      {catalog.value && tab === 'items' && (
        <div class="shop-items-list">
          <div class="shop-section-title">Билеты за осколки</div>
          {catalog.value.ticketPackages.map((pkg) => (
            <div key={pkg.skuId} class="shop-item-card">
              <div class="shop-item-icon">🎫</div>
              <div class="shop-item-info">
                <div class="shop-item-name">
                  {pkg.tickets} {pkg.tickets === 1 ? 'билет' : pkg.tickets < 5 ? 'билета' : 'билетов'}
                </div>
                <div class="shop-item-desc">
                  {shardsBalance < pkg.priceShards
                    ? `Не хватает ${pkg.priceShards - shardsBalance} 💎`
                    : ''}
                </div>
              </div>
              <button
                class="shop-item-buy-btn"
                disabled={loading || shardsBalance < pkg.priceShards}
                onClick={() => handlePurchase(pkg.skuId)}
              >
                {pkg.priceShards} 💎
              </button>
            </div>
          ))}

          <div class="shop-section-title">Прочее</div>
          <div class="shop-item-card">
            <div class="shop-item-icon">🏠</div>
            <div class="shop-item-info">
              <div class="shop-item-name">Сброс перезарядки укрытия</div>
              <div class="shop-item-desc">
                {shardsBalance < catalog.value.hideResetPriceShards
                  ? `Не хватает ${catalog.value.hideResetPriceShards - shardsBalance} 💎`
                  : 'Снова спрятаться без ожидания'}
              </div>
            </div>
            <button
              class="shop-item-buy-btn"
              disabled={loading || shardsBalance < catalog.value.hideResetPriceShards}
              onClick={() => handlePurchase('hide_reset')}
            >
              {catalog.value.hideResetPriceShards} 💎
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
