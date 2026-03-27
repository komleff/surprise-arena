// ============================================================================
// Призовые таблицы и логика редкости фигурок
// Чистые функции без побочных эффектов
// ============================================================================

import { Rarity } from './enums';
import type { HourlyShardTier, RarityPositionTier } from './config';

// ---------------------------------------------------------------------------
// Типы
// ---------------------------------------------------------------------------

/** Запись призовой таблицы для getHourlyPrize */
export interface HourlyPrizeEntry {
  /** Верхняя граница позиции (включительно) */
  maxPosition: number;
  /** Тип приза */
  type: 'premium' | 'shards';
  /** Размер приза (минуты премиума или количество Осколков) */
  amount: number;
}

/** Результат определения приза */
export interface HourlyPrizeResult {
  /** Тип приза */
  type: 'premium' | 'shards' | 'none';
  /** Размер приза (0 при type === 'none') */
  amount: number;
}

// ---------------------------------------------------------------------------
// Порядок редкостей для повышения
// ---------------------------------------------------------------------------

/** Упорядоченная последовательность редкостей (от Common до Mythic) */
const RARITY_ORDER: Rarity[] = [
  Rarity.Common,
  Rarity.Uncommon,
  Rarity.Rare,
  Rarity.Epic,
  Rarity.Legendary,
  Rarity.Mythic,
];

// ---------------------------------------------------------------------------
// Функции
// ---------------------------------------------------------------------------

/**
 * Определяет ежечасный приз по позиции в рейтинге.
 *
 * @param position — позиция игрока (1 = первое место)
 * @param prizes — таблица призов, отсортированная по maxPosition
 * @returns тип и размер приза; 'none' если позиция за пределами таблицы
 */
export function getHourlyPrize(
  position: number,
  prizes: HourlyPrizeEntry[],
): HourlyPrizeResult {
  for (const tier of prizes) {
    if (position <= tier.maxPosition) {
      return { type: tier.type, amount: tier.amount };
    }
  }
  return { type: 'none', amount: 0 };
}

/**
 * Определяет базовую редкость фигурки по позиции проигравшего.
 *
 * @param position — позиция проигравшего в рейтинге (1 = первое место)
 * @param rarityTiers — пороги редкости из конфигурации
 * @returns базовая редкость; Common если позиция за пределами всех порогов
 */
export function getBaseRarity(
  position: number,
  rarityTiers: RarityPositionTier[],
): Rarity {
  for (const tier of rarityTiers) {
    if (position <= tier.maxPosition) {
      return tier.rarity as Rarity;
    }
  }
  return Rarity.Common;
}

/**
 * Пытается повысить редкость фигурки на один уровень.
 *
 * @param baseRarity — базовая редкость
 * @param upgradeChance — шанс повышения (0–1, например 0.05 = 5%)
 * @param roll — случайное число [0, 1)
 * @returns итоговая редкость (повышенная или исходная)
 */
export function tryUpgradeRarity(
  baseRarity: Rarity,
  upgradeChance: number,
  roll: number,
): Rarity {
  // Mythic — максимальная редкость, повышение невозможно
  if (baseRarity === Rarity.Mythic) {
    return Rarity.Mythic;
  }

  if (roll < upgradeChance) {
    const currentIndex = RARITY_ORDER.indexOf(baseRarity);
    // Защита от неизвестного значения редкости
    if (currentIndex === -1 || currentIndex >= RARITY_ORDER.length - 1) {
      return baseRarity;
    }
    return RARITY_ORDER[currentIndex + 1];
  }

  return baseRarity;
}
