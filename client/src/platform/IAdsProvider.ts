import type { PlatformType } from './IAuthAdapter';
export type AdResultStatus = 'completed' | 'skipped' | 'error' | 'not_available';
export interface AdResult { status: AdResultStatus; errorMessage?: string; providerPayload?: Record<string, unknown>; }
export type AdPlacement = 'match_end' | 'daily_bonus' | 'double_reward' | 'extra_life';
export interface IAdsProvider { getPlatformType(): PlatformType; isAvailable(): boolean; isAdReady(placement: AdPlacement): Promise<boolean>; showRewardedAd(placement: AdPlacement): Promise<AdResult>; }
