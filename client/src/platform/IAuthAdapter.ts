/**
 * Интерфейс платформенного адаптера авторизации.
 * Абстрагирует получение credentials для разных платформ.
 */

export type PlatformType = 'telegram' | 'standalone' | 'yandex' | 'vk' | 'poki' | 'crazygames' | 'gamedistribution';

export interface PlatformCredentials {
  platformType: PlatformType;
  /** Данные для верификации на сервере (initData для Telegram, userId для Standalone) */
  platformData: string;
  /** Предпочтительный никнейм пользователя */
  nickname?: string;
}

/** Результат покупки через платформенный SDK */
export interface PurchaseResult {
  purchaseToken: string;
  signature: string;
  productID: string;
}

/** Интерфейс платёжного адаптера (опциональный) */
export interface IPaymentAdapter {
  /** Поддерживает ли платформа покупки */
  supportsPayments(): boolean;
  /** Инициировать покупку через SDK платформы */
  purchase(skuId: string): Promise<PurchaseResult>;
  /** Потребить покупку после подтверждения сервером */
  consumePurchase(purchaseToken: string): Promise<void>;
}

export interface IAuthAdapter {
  /**
   * Тип платформы.
   */
  getPlatformType(): PlatformType;

  /**
   * Доступна ли платформа в текущем окружении.
   */
  isAvailable(): boolean;

  /**
   * Получить credentials для авторизации.
   */
  getCredentials(): Promise<PlatformCredentials>;

  /**
   * Получить никнейм пользователя (если доступен).
   */
  getNickname(): string | null;

  /**
   * Запросить интерактивную авторизацию на платформе (опционально).
   *
   * @returns true если авторизация успешна, false если недоступна/отклонена
   */
  requestAuth?(): Promise<boolean>;
}
