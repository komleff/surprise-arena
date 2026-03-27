// In-memory кэш с TTL. Используется вместо Redis (Architecture 4.2).
// Допустимо для одного процесса (монолит). При перезапуске — сброс.

interface CacheEntry<T> {
  value: T
  expiresAt: number | null
}

class InMemoryCache {
  private store = new Map<string, CacheEntry<unknown>>()

  /** Записать значение с опциональным TTL в миллисекундах */
  set<T>(key: string, value: T, ttlMs?: number): void {
    const expiresAt = ttlMs ? Date.now() + ttlMs : null
    this.store.set(key, { value, expiresAt })
  }

  /** Прочитать значение; вернёт undefined если истёк TTL */
  get<T>(key: string): T | undefined {
    const entry = this.store.get(key)
    if (!entry) return undefined
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.store.delete(key)
      return undefined
    }
    return entry.value as T
  }

  /** Проверить наличие (с учётом TTL) */
  has(key: string): boolean {
    return this.get(key) !== undefined
  }

  /** Удалить ключ */
  delete(key: string): void {
    this.store.delete(key)
  }

  /**
   * Атомарная операция «записать, если не существует» (set-if-absent).
   * Для single-process архитектуры (Architecture 4.2) гарантирует,
   * что два параллельных запроса с одним ключом не пройдут оба —
   * только первый получит true, второй получит false.
   *
   * @returns true — ключ успешно зарезервирован; false — ключ уже существует
   */
  setIfAbsent<T>(key: string, value: T, ttlMs?: number): boolean {
    if (this.has(key)) return false
    this.set(key, value, ttlMs)
    return true
  }

  /** Очистить просроченные записи */
  cleanup(): void {
    const now = Date.now()
    for (const [key, entry] of this.store) {
      if (entry.expiresAt && now > entry.expiresAt) {
        this.store.delete(key)
      }
    }
  }
}

export const cache = new InMemoryCache()
