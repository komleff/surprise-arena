// Экран коллекции фигурок — Арена Сюрпризов (TZ-Screens 3.12)
// Сетка фигурок с рамками по редкости и счётчиками дубликатов

import { useEffect, useCallback } from 'preact/hooks'
import { signal } from '@preact/signals'
import { Rarity } from '@surprise-arena/shared'
import { injectStyles } from '../utils/injectStyles'
import { metaClient } from '../../api/metaClient'
import {
  popScreen,
} from '../signals/gameState'

// ---------------------------------------------------------------------------
// Локальные сигналы
// ---------------------------------------------------------------------------

/** Данные коллекции — сгруппированные фигурки */
interface FigurineDisplay {
  figurineId: string
  rarity: Rarity
  count: number
  unlocked: boolean
}

const collectionItems = signal<FigurineDisplay[]>([])
const totalCount = signal(0)
const uniqueCount = signal(0)
const loading = signal(false)

// ---------------------------------------------------------------------------
// Маппинг figurineId → название и emoji по редкости
// ---------------------------------------------------------------------------

/** Названия фигурок по идентификатору */
const FIGURINE_NAMES: Record<string, string> = {
  common_1: 'Цыплёнок', common_2: 'Котёнок', common_3: 'Щенок', common_4: 'Зайчик',
  uncommon_1: 'Лисёнок', uncommon_2: 'Панда', uncommon_3: 'Совёнок', uncommon_4: 'Дельфин',
  rare_1: 'Единорог', rare_2: 'Грифон', rare_3: 'Феникс', rare_4: 'Дракончик',
  epic_1: 'Золотой Дракон', epic_2: 'Ледяной Голем', epic_3: 'Огненный Феникс', epic_4: 'Небесный Страж',
  legendary_1: 'Космический Кит', legendary_2: 'Звёздный Змей', legendary_3: 'Лунный Волк', legendary_4: 'Солнечный Лев',
  mythic_1: 'Хранитель Вселенной', mythic_2: 'Повелитель Времени', mythic_3: 'Архитектор Миров', mythic_4: 'Создатель Звёзд',
}

/** Emoji по редкости */
export const RARITY_EMOJI: Record<string, string> = {
  common: '⭐', uncommon: '🌟', rare: '💎', epic: '🔮', legendary: '👑', mythic: '🌌',
}

/** Цвета по редкости */
export const RARITY_COLORS: Record<string, string> = {
  common: '#9ca3af', uncommon: '#22c55e', rare: '#3b82f6', epic: '#8b5cf6', legendary: '#f59e0b', mythic: '#ec4899',
}

/** Получить название фигурки по id */
export function getFigurineName(figurineId: string): string {
  return FIGURINE_NAMES[figurineId] ?? figurineId
}

// ---------------------------------------------------------------------------
// Стили
// ---------------------------------------------------------------------------

const STYLES_ID = 'collection-screen-styles'

const styles = `
  .collection-screen {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0e17 0%, #111827 100%);
    color: #e6f3ff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: 16px;
    box-sizing: border-box;
  }

  .collection-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 8px;
  }

  .collection-back-btn {
    background: none;
    border: none;
    color: #60a5fa;
    font-size: 16px;
    cursor: pointer;
    padding: 8px;
  }

  .collection-title {
    font-size: 20px;
    font-weight: 700;
  }

  .collection-counts {
    display: flex;
    gap: 16px;
    margin-bottom: 12px;
    padding: 8px 12px;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 8px;
  }

  .collection-count-item {
    font-size: 13px;
    color: #94a3b8;
  }

  .collection-count-value {
    font-weight: 700;
    color: #e6f3ff;
  }

  .collection-hint {
    font-size: 12px;
    color: #6b7280;
    margin-bottom: 16px;
    line-height: 1.4;
  }

  .collection-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    overflow-y: auto;
    padding-bottom: 60px;
  }

  .collection-cell {
    aspect-ratio: 1;
    border-radius: 12px;
    border: 2px solid rgba(255, 255, 255, 0.1);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    position: relative;
    background: rgba(255, 255, 255, 0.03);
    transition: transform 150ms;
  }

  .collection-cell:active {
    transform: scale(0.95);
  }

  .collection-cell.locked {
    opacity: 0.35;
    filter: grayscale(1);
  }

  .collection-cell-icon {
    font-size: 28px;
    margin-bottom: 4px;
  }

  .collection-cell-name {
    font-size: 10px;
    color: #94a3b8;
    text-align: center;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 90%;
  }

  .collection-cell-count {
    position: absolute;
    top: 4px;
    right: 4px;
    background: rgba(0, 0, 0, 0.6);
    color: #e6f3ff;
    font-size: 10px;
    font-weight: 700;
    border-radius: 6px;
    padding: 1px 5px;
  }

  .collection-empty {
    text-align: center;
    padding: 40px 0;
    color: #6b7280;
    font-size: 14px;
  }
`

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

/** Цвет рамки по редкости */
function rarityBorderColor(rarity: Rarity): string {
  switch (rarity) {
    case Rarity.Common:
      return 'rgba(156, 163, 175, 0.5)'
    case Rarity.Uncommon:
      return 'rgba(34, 197, 94, 0.6)'
    case Rarity.Rare:
      return 'rgba(59, 130, 246, 0.7)'
    case Rarity.Epic:
      return 'rgba(168, 85, 247, 0.8)'
    case Rarity.Legendary:
      return 'rgba(251, 191, 36, 0.9)'
    case Rarity.Mythic:
      return 'rgba(239, 68, 68, 0.9)'
    default:
      return 'rgba(255, 255, 255, 0.1)'
  }
}

// ---------------------------------------------------------------------------
// Компонент
// ---------------------------------------------------------------------------

export function CollectionScreen() {
  // Инжектируем стили
  useEffect(() => {
    injectStyles(STYLES_ID, styles)
  }, [])

  // Загружаем данные коллекции с сервера
  useEffect(() => {
    async function fetchCollection() {
      loading.value = true
      try {
        const data = await metaClient.getCollection()

        // Группируем фигурки по figurineId для подсчёта дубликатов
        const grouped = new Map<string, FigurineDisplay>()
        for (const item of data.items) {
          const existing = grouped.get(item.figurineId)
          if (existing) {
            existing.count += 1
          } else {
            grouped.set(item.figurineId, {
              figurineId: item.figurineId,
              rarity: item.rarity,
              count: 1,
              unlocked: true,
            })
          }
        }

        // Добавляем незакрытые фигурки для полной сетки (24 фигурки)
        const rarities: Rarity[] = [
          Rarity.Common, Rarity.Uncommon, Rarity.Rare,
          Rarity.Epic, Rarity.Legendary, Rarity.Mythic,
        ]
        for (const rarity of rarities) {
          for (let d = 1; d <= 4; d++) {
            const fId = `${rarity}_${d}`
            if (!grouped.has(fId)) {
              grouped.set(fId, {
                figurineId: fId,
                rarity,
                count: 0,
                unlocked: false,
              })
            }
          }
        }

        // Сортируем: сначала по порядку редкости, потом по номеру дизайна
        const rarityOrder: Record<string, number> = {
          common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5,
        }
        const sorted = [...grouped.values()].sort((a, b) => {
          const ra = rarityOrder[a.rarity] ?? 0
          const rb = rarityOrder[b.rarity] ?? 0
          if (ra !== rb) return ra - rb
          return a.figurineId.localeCompare(b.figurineId)
        })

        collectionItems.value = sorted
        totalCount.value = data.stats.total
        uniqueCount.value = data.stats.unique
      } catch (err) {
        console.error('[CollectionScreen] Ошибка загрузки коллекции:', err)
      } finally {
        loading.value = false
      }
    }

    fetchCollection()
  }, [])

  // Обработчик «Назад»
  const handleBack = useCallback(() => {
    popScreen()
  }, [])

  const items = collectionItems.value
  const total = totalCount.value
  const unique = uniqueCount.value

  return (
    <div class="collection-screen">
      {/* Заголовок */}
      <div class="collection-header">
        <button class="collection-back-btn" onClick={handleBack}>
          ← Назад
        </button>
        <div class="collection-title">Коллекция</div>
      </div>

      {/* Счётчики */}
      <div class="collection-counts">
        <div class="collection-count-item">
          Всего: <span class="collection-count-value">{total}</span>
        </div>
        <div class="collection-count-item">
          Уникальных: <span class="collection-count-value">{unique}</span>
        </div>
      </div>

      {/* Подсказка */}
      <div class="collection-hint">
        Фигурки выпадают при проигрыше атаки в Лиге сюрпризов. Чем выше ранг — тем реже.
      </div>

      {/* Загрузка */}
      {loading.value && items.length === 0 && (
        <div class="collection-empty">Загрузка коллекции...</div>
      )}

      {/* Пустая коллекция (после загрузки) */}
      {!loading.value && items.length === 0 && (
        <div class="collection-empty">
          У вас пока нет фигурок. Участвуйте в боях в Лиге сюрпризов!
        </div>
      )}

      {/* Сетка фигурок */}
      <div class="collection-grid">
        {items.map((item) => (
          <div
            key={item.figurineId}
            class={`collection-cell ${item.unlocked ? '' : 'locked'}`}
            style={{ borderColor: rarityBorderColor(item.rarity) }}
          >
            <div class="collection-cell-icon">
              {item.unlocked
                ? (RARITY_EMOJI[item.rarity] ?? '⭐')
                : '🔒'}
            </div>
            <div class="collection-cell-name">
              {item.unlocked ? getFigurineName(item.figurineId) : '???'}
            </div>
            {item.count > 1 && (
              <div class="collection-cell-count">x{item.count}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
