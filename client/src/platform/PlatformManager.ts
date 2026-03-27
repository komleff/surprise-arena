// Менеджер платформ — Surprise Arena
// Определяет текущую платформу и предоставляет соответствующие адаптеры.
// Поддерживаемые платформы: Yandex Games, VK (TODO), Standalone

import type { IAuthAdapter, PlatformType } from './IAuthAdapter'
import type { IAdsProvider } from './IAdsProvider'
import { YandexAdapter } from './YandexAdapter'
import { StandaloneAdapter } from './StandaloneAdapter'
import { MockAdsProvider } from './MockAdsProvider'
import { YandexAdsProvider } from './YandexAdsProvider'

class PlatformManager {
  private adapter: IAuthAdapter | null = null
  private adsProvider: IAdsProvider | null = null
  private detectedPlatform: PlatformType | null = null

  /**
   * Определение платформы и создание адаптеров.
   * Приоритет: Yandex → VK (TODO) → Standalone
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

    // 2. VK — TODO: реализовать VKAdapter в Phase 5
    // const vkAdapter = new VKAdapter()
    // if (vkAdapter.isAvailable()) { ... }

    // 3. Standalone (dev mode)
    this.adapter = new StandaloneAdapter()
    this.detectedPlatform = 'dev'
    console.log('[PlatformManager] Платформа: Standalone (dev)')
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
      case 'dev': {
        this.adsProvider = new MockAdsProvider()
        console.log('[PlatformManager] Реклама: Mock (dev)')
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
    return this.detectedPlatform ?? 'dev'
  }

  isYandex(): boolean {
    return this.getPlatformType() === 'yandex'
  }

  isStandalone(): boolean {
    return this.getPlatformType() === 'dev'
  }

  getYandexAdapter(): YandexAdapter | null {
    if (this.isYandex() && this.adapter instanceof YandexAdapter) {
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
}

export const platformManager = new PlatformManager()
