// Менеджер платформ — Surprise Arena
// Определяет текущую платформу и предоставляет соответствующие адаптеры.
// Поддерживаемые платформы: Yandex Games, VK Games, Standalone

import type { IAuthAdapter, IPaymentAdapter, PlatformType } from './IAuthAdapter'
import type { IAdsProvider } from './IAdsProvider'
import { YandexAdapter } from './YandexAdapter'
import { VKAdapter } from './VKAdapter'
import { StandaloneAdapter } from './StandaloneAdapter'
import { MockAdsProvider } from './MockAdsProvider'
import { YandexAdsProvider } from './YandexAdsProvider'
import { VKAdsProvider } from './VKAdsProvider'

class PlatformManager {
  private adapter: IAuthAdapter | null = null
  private adsProvider: IAdsProvider | null = null
  private detectedPlatform: PlatformType | null = null

  /**
   * Определение платформы и создание адаптеров.
   * Приоритет: Yandex → VK → Standalone
   */
  initialize(): IAuthAdapter {
    // 1. Yandex Games
    const yandexAdapter = new YandexAdapter()
    if (yandexAdapter.isAvailable()) {
      this.adapter = yandexAdapter
      this.detectedPlatform = 'yandex'
      console.log('[PlatformManager] Платформа: Яндекс Игры')
      this.initializeAdsProvider()
      return this.adapter
    }

    // 2. VK
    const vkAdapter = new VKAdapter()
    if (vkAdapter.isAvailable()) {
      this.adapter = vkAdapter
      this.detectedPlatform = 'vk'
      console.log('[PlatformManager] Платформа: VK Games')
      this.initializeAdsProvider()
      return this.adapter
    }

    // 3. Standalone (dev mode)
    this.adapter = new StandaloneAdapter()
    this.detectedPlatform = 'standalone'
    console.log('[PlatformManager] Платформа: Standalone')
    this.initializeAdsProvider()
    return this.adapter
  }

  private initializeAdsProvider(): void {
    switch (this.detectedPlatform) {
      case 'yandex': {
        const yandexAds = new YandexAdsProvider()
        if (yandexAds.isAvailable()) {
          this.adsProvider = yandexAds
          console.log('[PlatformManager] Реклама: Yandex')
        }
        return
      }
      case 'vk': {
        const vkAds = new VKAdsProvider()
        if (vkAds.isAvailable()) {
          this.adsProvider = vkAds
          console.log('[PlatformManager] Реклама: VK')
        }
        return
      }
      case 'standalone': {
        this.adsProvider = new MockAdsProvider()
        console.log('[PlatformManager] Реклама: Mock (standalone)')
        return
      }
      default:
        console.log('[PlatformManager] Нет провайдера рекламы для:', this.detectedPlatform)
    }
  }

  getAdapter(): IAuthAdapter {
    if (!this.adapter) {
      return this.initialize()
    }
    return this.adapter
  }

  getAdsProvider(): IAdsProvider | null {
    if (!this.adapter) {
      this.initialize()
    }
    return this.adsProvider
  }

  isAdsAvailable(): boolean {
    return this.adsProvider?.isAvailable() ?? false
  }

  getPlatformType(): PlatformType {
    if (!this.detectedPlatform) {
      this.initialize()
    }
    return this.detectedPlatform ?? 'standalone'
  }

  isYandex(): boolean {
    return this.getPlatformType() === 'yandex'
  }

  isStandalone(): boolean {
    return this.getPlatformType() === 'standalone'
  }

  getYandexAdapter(): YandexAdapter | null {
    if (this.isYandex() && this.adapter instanceof YandexAdapter) {
      return this.adapter
    }
    return null
  }

  isVK(): boolean {
    return this.getPlatformType() === 'vk'
  }

  getVKAdapter(): VKAdapter | null {
    if (this.isVK() && this.adapter instanceof VKAdapter) {
      return this.adapter
    }
    return null
  }

  getStandaloneAdapter(): StandaloneAdapter | null {
    if (this.isStandalone() && this.adapter instanceof StandaloneAdapter) {
      return this.adapter
    }
    return null
  }

  /** Получить платёжный адаптер (если платформа поддерживает покупки) */
  getPaymentAdapter(): IPaymentAdapter | null {
    const adapter = this.getAdapter()
    if ('supportsPayments' in adapter) {
      const paymentAdapter = adapter as unknown as IPaymentAdapter
      return paymentAdapter.supportsPayments() ? paymentAdapter : null
    }
    return null
  }
}

export const platformManager = new PlatformManager()
