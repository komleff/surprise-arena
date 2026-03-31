import { Rarity } from '@surprise-arena/shared'

const FIGURINE_NAMES: Record<string, string> = {
  common_1: 'Цыплёнок', common_2: 'Котёнок', common_3: 'Щенок', common_4: 'Зайчик',
  uncommon_1: 'Лисёнок', uncommon_2: 'Панда', uncommon_3: 'Совёнок', uncommon_4: 'Дельфин',
  rare_1: 'Единорог', rare_2: 'Грифон', rare_3: 'Феникс', rare_4: 'Дракончик',
  epic_1: 'Золотой Дракон', epic_2: 'Ледяной Голем', epic_3: 'Огненный Феникс', epic_4: 'Небесный Страж',
  legendary_1: 'Космический Кит', legendary_2: 'Звёздный Змей', legendary_3: 'Лунный Волк', legendary_4: 'Солнечный Лев',
  mythic_1: 'Хранитель Вселенной', mythic_2: 'Повелитель Времени', mythic_3: 'Архитектор Миров', mythic_4: 'Создатель Звёзд',
}

export const RARITY_EMOJI: Record<Rarity, string> = {
  [Rarity.Common]: '⭐', [Rarity.Uncommon]: '🌟', [Rarity.Rare]: '💎',
  [Rarity.Epic]: '🔮', [Rarity.Legendary]: '👑', [Rarity.Mythic]: '🌌',
}

export const RARITY_COLORS: Record<Rarity, string> = {
  [Rarity.Common]: '#9ca3af', [Rarity.Uncommon]: '#22c55e', [Rarity.Rare]: '#3b82f6',
  [Rarity.Epic]: '#8b5cf6', [Rarity.Legendary]: '#f59e0b', [Rarity.Mythic]: '#ec4899',
}

export function getFigurineName(figurineId: string): string {
  return FIGURINE_NAMES[figurineId] ?? figurineId
}
