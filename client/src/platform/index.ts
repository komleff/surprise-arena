// Экспорты платформенного модуля — Surprise Arena
// Поддерживаемые платформы: Yandex, VK (релиз), OK (пострелиз), Standalone (тест)

export { platformManager } from './PlatformManager'
export { YandexAdapter } from './YandexAdapter'
export { StandaloneAdapter } from './StandaloneAdapter'
export type { IAuthAdapter, PlatformCredentials, PlatformType } from './IAuthAdapter'

// Рекламные провайдеры
export type { IAdsProvider, AdResult, AdResultStatus, AdPlacement } from './IAdsProvider'
export { MockAdsProvider } from './MockAdsProvider'
export { YandexAdsProvider } from './YandexAdsProvider'
