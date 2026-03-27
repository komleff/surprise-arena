/**
 * Адаптер авторизации для VK Games.
 * Использует VK Bridge SDK для получения данных игрока.
 * На данный момент — заглушка; полная интеграция VK Bridge будет при тестировании на платформе VK.
 */

import type { IAuthAdapter, PlatformCredentials, PlatformType } from './IAuthAdapter';

/** Минимальная типизация VK Bridge */
interface VKBridge {
  send(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>>;
}

/** Информация о пользователе VK */
interface VKUserInfo {
  id: number;
  first_name: string;
  last_name: string;
}

declare global {
  interface Window {
    vkBridge?: VKBridge;
  }
}

/**
 * Проверяет наличие VK launch params в URL.
 * VK платформа добавляет параметры вида vk_user_id, vk_app_id и т.д.
 */
function hasVKLaunchParams(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.has('vk_user_id') && params.has('vk_app_id');
}

export class VKAdapter implements IAuthAdapter {
  private bridge: VKBridge | null = null;
  private userInfo: VKUserInfo | null = null;
  private initPromise: Promise<void> | null = null;

  constructor() {
    if (typeof window !== 'undefined' && window.vkBridge) {
      this.bridge = window.vkBridge;
      // Начинаем загрузку данных пользователя асинхронно
      this.initPromise = this.initializeUser();
    }
  }

  /**
   * Асинхронная инициализация данных пользователя VK.
   */
  private async initializeUser(): Promise<void> {
    if (!this.bridge) return;

    try {
      const result = await this.bridge.send('VKWebAppGetUserInfo');
      this.userInfo = {
        id: result.id as number,
        first_name: result.first_name as string,
        last_name: result.last_name as string,
      };
      console.log('[VKAdapter] Пользователь инициализирован:', {
        id: this.userInfo.id,
        name: `${this.userInfo.first_name} ${this.userInfo.last_name}`,
      });
    } catch (error) {
      console.error('[VKAdapter] Не удалось получить данные пользователя:', error);
      this.userInfo = null;
    }
  }

  getPlatformType(): PlatformType {
    return 'vk';
  }

  isAvailable(): boolean {
    // VK Bridge доступен ИЛИ есть VK launch params в URL
    return !!(typeof window !== 'undefined' && (window.vkBridge || hasVKLaunchParams()));
  }

  async getCredentials(): Promise<PlatformCredentials> {
    // Ждём завершения инициализации если она ещё идёт
    if (this.initPromise) {
      await this.initPromise;
    }

    // Если VK Bridge недоступен, пробуем из launch params
    if (!this.bridge) {
      const params = new URLSearchParams(window.location.search);
      const vkUserId = params.get('vk_user_id');
      if (!vkUserId) {
        throw new Error('VK Bridge: не удалось получить ID пользователя');
      }

      return {
        platformType: 'vk',
        platformData: window.location.search,
        nickname: undefined,
      };
    }

    // Используем VK Bridge для получения токена авторизации
    try {
      const authResult = await this.bridge.send('VKWebAppGetAuthToken', {
        app_id: this.getAppId(),
        scope: '',
      });
      const token = authResult.access_token as string;

      const nickname = this.userInfo
        ? `${this.userInfo.first_name} ${this.userInfo.last_name}`.trim()
        : undefined;

      return {
        platformType: 'vk',
        platformData: token,
        nickname,
      };
    } catch (error) {
      console.error('[VKAdapter] Ошибка получения токена:', error);
      // Fallback к launch params
      return {
        platformType: 'vk',
        platformData: window.location.search,
        nickname: this.getNickname() ?? undefined,
      };
    }
  }

  getNickname(): string | null {
    if (!this.userInfo) return null;
    return `${this.userInfo.first_name} ${this.userInfo.last_name}`.trim() || null;
  }

  /**
   * Запросить авторизацию через VK Bridge или launch params.
   * Если VK Bridge недоступен, используем launch params как fallback.
   * @returns true если авторизация успешна
   */
  async requestAuth(): Promise<boolean> {
    // Если VK Bridge доступен — запрашиваем токен через него
    if (this.bridge) {
      try {
        await this.bridge.send('VKWebAppGetAuthToken', {
          app_id: this.getAppId(),
          scope: '',
        });
        // Обновляем данные пользователя после авторизации
        await this.initializeUser();
        return true;
      } catch (error) {
        console.error('[VKAdapter] Ошибка авторизации через VK Bridge:', error);
        return false;
      }
    }

    // VK Bridge недоступен — проверяем launch params
    if (hasVKLaunchParams()) {
      return true;
    }

    return false;
  }

  /**
   * Получить ID приложения VK из launch params.
   */
  private getAppId(): number {
    if (typeof window === 'undefined') return 0;
    const params = new URLSearchParams(window.location.search);
    return parseInt(params.get('vk_app_id') || '0', 10);
  }

  /**
   * Получить ID пользователя VK (для отладки).
   */
  getUserId(): number | null {
    return this.userInfo?.id ?? null;
  }
}
