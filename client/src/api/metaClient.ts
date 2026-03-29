// HTTP-клиент для REST API Арены Сюрпризов
// Обёртка над fetch с авторизацией и обработкой ошибок

import { signal } from '@preact/signals'
import type {
  BootstrapResponse,
  HuntStartResponse,
  RaidStartResponse,
  LeaderboardEntry,
  ProfilePublic,
  JournalEntry,
  ShopCatalog,
  CollectionItem,
} from '@surprise-arena/shared'

import { generateUUID } from '../utils/uuid'

const BASE_URL = '/api/v1'

// Токен авторизации — используется в заголовках запросов
export const authToken = signal<string | null>(null)

/** Стандартная ошибка API */
export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }
}

/**
 * Универсальный запрос к серверу.
 * Добавляет заголовки авторизации, парсит JSON, обрабатывает ошибки.
 */
async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }

  const token = authToken.value
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
    headers['x-profile-id'] = token
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (!response.ok) {
    // Пытаемся извлечь структурированную ошибку
    let errorCode = 'UNKNOWN'
    let errorMessage = `HTTP ${response.status}`
    try {
      const errorBody = await response.json()
      errorCode = errorBody.error || errorCode
      errorMessage = errorBody.message || errorMessage
    } catch {
      // Тело ответа не JSON — используем статус
    }
    throw new ApiRequestError(response.status, errorCode, errorMessage)
  }

  // Пустой ответ (204 No Content)
  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}

/**
 * REST-клиент для взаимодействия с серверными эндпоинтами.
 * Все методы возвращают Promise с типизированным ответом.
 */
export const metaClient = {
  /** Агрегат главного экрана — профиль, билеты, осколки, камбэк */
  bootstrap: () =>
    request<BootstrapResponse>('GET', '/surprise/bootstrap'),

  /** Начать охоту (случайный подбор) — стоит 1 билет */
  startHunt: () =>
    request<HuntStartResponse>('POST', '/surprise/hunt/start'),

  /** Начать рейд на конкретного игрока */
  startRaid: (targetPlayerId: string) =>
    request<RaidStartResponse>('POST', '/surprise/raid/start', { targetPlayerId }),

  /** Начать ответный рейд из журнала */
  startRevenge: (logEntryId: string) =>
    request<{ duelId: string; joinToken: string }>('POST', '/surprise/revenge/start', { logEntryId }),

  /** Получить таблицу рейтинга */
  getLeaderboard: async (limit?: number): Promise<LeaderboardEntry[]> => {
    const data = await request<{ entries: LeaderboardEntry[] }>('GET', `/surprise/leaderboard?limit=${limit || 50}`)
    return data.entries ?? []
  },

  /** Получить публичный профиль игрока */
  getProfile: (id: string) =>
    request<ProfilePublic>('GET', `/surprise/profile/${id}`),

  /** Получить журнал событий */
  getJournal: async (): Promise<JournalEntry[]> => {
    const data = await request<{ entries: JournalEntry[] }>('GET', '/surprise/journal')
    return data.entries ?? []
  },

  /** Отметить записи журнала как прочитанные */
  markRead: (entryIds: string[]) =>
    request<void>('POST', '/surprise/journal/read', { entryIds }),

  /** Каталог магазина (server-authority) */
  getShopCatalog: () =>
    request<ShopCatalog>('GET', '/surprise/shop/catalog'),

  /** Покупка товара за осколки (билеты и др.) */
  buyItem: (itemId: string) =>
    request<{ success: boolean }>('POST', '/surprise/shop/buy-item', { itemId, idempotencyKey: generateUUID() }),

  /** Покупка осколков за платформенную валюту */
  buyShards: (skuId: string, purchaseToken: string, signature: string) =>
    request<{ shardsGranted: number }>('POST', '/surprise/shop/buy-shards', { skuId, platformTxId: purchaseToken, signature }),

  /** Покупка VIP за платформенную валюту (durationHours определяется серверным каталогом) */
  buyVip: (skuId: string, purchaseToken: string, signature: string) =>
    request<void>('POST', '/surprise/shop/buy-vip', { skuId, platformTxId: purchaseToken, signature }),

  /** Получить награду за рекламное видео */
  claimReward: (rewardType: 'ticket' | 'mass_restore', idempotencyKey: string, platformAdSignature?: string) =>
    request<{ success: boolean }>('POST', '/surprise/rewarded/claim', { rewardType, idempotencyKey, platformAdSignature }),

  /** Купить время в укрытии */
  buyHide: (hours: number) =>
    request<void>('POST', '/surprise/hide/buy', { hours }),

  /** Досрочно выйти из укрытия */
  stopHide: () =>
    request<void>('POST', '/surprise/hide/stop'),

  /** Получить коллекцию фигурок */
  getCollection: () =>
    request<{ items: CollectionItem[]; stats: { total: number; unique: number } }>('GET', '/surprise/collection'),

  /** Гостевой вход — создаёт временный профиль */
  guestLogin: () =>
    request<{ token: string; profile: BootstrapResponse }>('POST', '/auth/guest'),

  /** Авторизация через платформу (Yandex, VK и др.) */
  platformLogin: (platformType: string, platformToken: string, displayName?: string) =>
    request<{ token: string; profile: BootstrapResponse }>('POST', '/auth/platform', {
      platformType,
      platformToken,
      displayName,
    }),

  /** Проверка токена — возвращает профиль авторизованного пользователя */
  getMe: () =>
    request<{ profile: { id: string; displayName: string } }>('GET', '/auth/me'),
}
