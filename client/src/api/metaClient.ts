// HTTP-клиент для REST API Арены Сюрпризов
import { Signal } from '../state/GameState'
import type {
  BootstrapResponse, HuntStartResponse, RaidStartResponse,
  LeaderboardEntry, ProfilePublic, JournalEntry, ShopCatalog, CollectionItem,
} from '@surprise-arena/shared'
import { generateUUID } from '../utils/uuid'

const BASE_URL = '/api/v1'
export const authToken = new Signal<string | null>(null)

export class ApiRequestError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message)
    this.name = 'ApiRequestError'
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const token = authToken.value
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
    headers['x-profile-id'] = token
  }
  const response = await fetch(`${BASE_URL}${path}`, {
    method, headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    let errorCode = 'UNKNOWN'
    let errorMessage = `HTTP ${response.status}`
    try {
      const errorBody = await response.json()
      errorCode = errorBody.error || errorCode
      errorMessage = errorBody.message || errorMessage
    } catch { /* Тело ответа не JSON */ }
    throw new ApiRequestError(response.status, errorCode, errorMessage)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const metaClient = {
  bootstrap: () => request<BootstrapResponse>('GET', '/surprise/bootstrap'),
  startHunt: () => request<HuntStartResponse>('POST', '/surprise/hunt/start'),
  startRaid: (targetPlayerId: string) => request<RaidStartResponse>('POST', '/surprise/raid/start', { targetPlayerId }),
  startRevenge: (logEntryId: string) => request<{ duelId: string; joinToken: string }>('POST', '/surprise/revenge/start', { logEntryId }),
  getLeaderboard: async (limit?: number): Promise<LeaderboardEntry[]> => {
    const data = await request<{ entries: LeaderboardEntry[] }>('GET', `/surprise/leaderboard?limit=${limit || 50}`)
    return data.entries ?? []
  },
  getProfile: (id: string) => request<ProfilePublic>('GET', `/surprise/profile/${id}`),
  getJournal: async (): Promise<JournalEntry[]> => {
    const data = await request<{ entries: JournalEntry[] }>('GET', '/surprise/journal')
    return data.entries ?? []
  },
  markRead: (entryIds: string[]) => request<void>('POST', '/surprise/journal/read', { entryIds }),
  getShopCatalog: () => request<ShopCatalog>('GET', '/surprise/shop/catalog'),
  buyItem: (itemId: string) => request<{ success: boolean }>('POST', '/surprise/shop/buy-item', { itemId, idempotencyKey: generateUUID() }),
  buyShards: (skuId: string, purchaseToken: string, signature: string) => request<{ shardsGranted: number }>('POST', '/surprise/shop/buy-shards', { skuId, platformTxId: purchaseToken, signature }),
  buyVip: (skuId: string, purchaseToken: string, signature: string) => request<void>('POST', '/surprise/shop/buy-vip', { skuId, platformTxId: purchaseToken, signature }),
  claimReward: (rewardType: 'ticket' | 'mass_restore', idempotencyKey: string, platformAdSignature?: string) => request<{ success: boolean }>('POST', '/surprise/rewarded/claim', { rewardType, idempotencyKey, platformAdSignature }),
  buyHide: (hours: number) => request<void>('POST', '/surprise/hide/buy', { hours }),
  stopHide: () => request<void>('POST', '/surprise/hide/stop'),
  getCollection: () => request<{ items: CollectionItem[]; stats: { total: number; unique: number } }>('GET', '/surprise/collection'),
  guestLogin: () => request<{ token: string; profile: { id: string; displayName: string } }>('POST', '/auth/guest'),
  platformLogin: (platformType: string, platformToken: string, displayName?: string) => request<{ token: string; profile: { id: string; displayName: string } }>('POST', '/auth/platform', { platformType, platformToken, displayName }),
  getMe: () => request<{ profile: { id: string; displayName: string } }>('GET', '/auth/me'),
}
