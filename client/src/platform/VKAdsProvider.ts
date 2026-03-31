/**
 * Провайдер рекламы для VK Games.
 * Использует VK Bridge для показа rewarded video.
 * На данный момент — заглушка; полная интеграция при тестировании на платформе VK.
 */

import type { PlatformType } from './IAuthAdapter';
import type { IAdsProvider, AdPlacement, AdResult } from './IAdsProvider';

/** Минимальная типизация VK Bridge */
interface VKBridge {
  send(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>>;
}

declare global {
  interface Window {
    vkBridge?: VKBridge;
  }
}

const AD_TIMEOUT_MS = 30000;

export class VKAdsProvider implements IAdsProvider {
  private bridge: VKBridge | null = null;

  constructor() {
    if (typeof window !== 'undefined' && window.vkBridge) {
      this.bridge = window.vkBridge;
    }
  }

  getPlatformType(): PlatformType {
    return 'vk';
  }

  isAvailable(): boolean {
    return !!this.bridge;
  }

  async isAdReady(_placement: AdPlacement): Promise<boolean> {
    if (!this.bridge) return false;

    try {
      const result = await this.bridge.send('VKWebAppCheckNativeAds', {
        ad_format: 'reward',
      });
      return result.result as boolean;
    } catch (error) {
      console.warn('[VKAdsProvider] Проверка готовности рекламы не удалась:', error);
      return false;
    }
  }

  async showRewardedAd(placement: AdPlacement): Promise<AdResult> {
    if (!this.bridge) {
      return { status: 'not_available', errorMessage: 'VK Bridge недоступен' };
    }

    console.log(`[VKAdsProvider] Показ рекламы: ${placement}`);

    try {
      // Создаём промис с таймаутом
      const adPromise = this.bridge.send('VKWebAppShowNativeAds', {
        ad_format: 'reward',
      });

      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        setTimeout(() => reject(new Error('Таймаут показа рекламы')), AD_TIMEOUT_MS);
      });

      const result = await Promise.race([adPromise, timeoutPromise]);
      const success = result.result as boolean;

      if (success) {
        console.log('[VKAdsProvider] Реклама успешно просмотрена');
        return { status: 'completed', providerPayload: { platform: 'vk', placement, timestamp: Date.now() } };
      }

      console.log('[VKAdsProvider] Реклама пропущена');
      return { status: 'skipped' };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Неизвестная ошибка';
      console.warn(`[VKAdsProvider] Ошибка: ${message}`);
      return { status: 'error', errorMessage: message };
    }
  }
}
