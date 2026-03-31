export type PlatformType = 'telegram' | 'standalone' | 'yandex' | 'vk' | 'poki' | 'crazygames' | 'gamedistribution';
export interface PlatformCredentials { platformType: PlatformType; platformData: string; nickname?: string; }
export interface PurchaseResult { purchaseToken: string; signature: string; productID: string; }
export interface IPaymentAdapter { supportsPayments(): boolean; purchase(skuId: string): Promise<PurchaseResult>; consumePurchase(purchaseToken: string): Promise<void>; }
export interface IAuthAdapter { getPlatformType(): PlatformType; isAvailable(): boolean; getCredentials(): Promise<PlatformCredentials>; getNickname(): string | null; requestAuth?(): Promise<boolean>; }
