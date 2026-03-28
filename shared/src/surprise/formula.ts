// ============================================================================
// Боевые формулы — Арена Сюрпризов
// Чистые функции: детерминированный результат, без side-effects.
// Единый источник боевой математики для клиента и сервера.
// ============================================================================

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

/** Сигмоида: преобразует произвольное число в диапазон (0, 1) */
function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/** Ограничение значения в диапазоне [min, max] */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// ---------------------------------------------------------------------------
// Формула шанса победы (Арх. 7.2, GDD 8)
// ---------------------------------------------------------------------------

/**
 * Рассчитывает шанс победы нападающего.
 *
 * Формула сигмоиды:
 *   winChance = minChance + (1 - 2 * minChance) * sigmoid(k * ln(selfWeight / enemyWeight) + actionShift)
 *
 * @param selfWeight   — масса атакующего (г)
 * @param enemyWeight  — масса цели (г)
 * @param actionShift  — сдвиг действия (actionShiftAA = 0 или actionShiftAD = -0.30)
 * @param minChance    — минимальный шанс победы (нижняя граница)
 * @param k            — крутизна кривой сигмоиды
 * @returns вероятность в диапазоне [minChance, 1 - minChance]
 */
export function calcWinChance(
  selfWeight: number,
  enemyWeight: number,
  actionShift: number,
  minChance: number,
  k: number,
): number {
  // Логарифм отношения масс — ядро формулы
  const logRatio = Math.log(selfWeight / enemyWeight);
  const raw = minChance + (1 - 2 * minChance) * sigmoid(k * logRatio + actionShift);
  // Гарантируем нахождение в допустимом диапазоне
  return clamp(raw, minChance, 1 - minChance);
}

// ---------------------------------------------------------------------------
// Формула побега (Арх. 7.3, GDD 7.4)
// ---------------------------------------------------------------------------

/**
 * Рассчитывает шанс успешного побега (flee vs attack).
 *
 * Формула:
 *   fleeSuccess = baseFlee + fleeWeightFactor * (enemyWeight - selfWeight) / (enemyWeight + selfWeight)
 *
 * Лёгкий беглец (selfWeight < enemyWeight) получает бонус к побегу.
 *
 * @param selfWeight        — масса беглеца (г)
 * @param enemyWeight       — масса перехватчика (г)
 * @param baseFlee          — базовый шанс побега
 * @param fleeWeightFactor  — коэффициент влияния разницы масс
 * @returns вероятность в диапазоне [0, 1]
 */
export function calcFleeSuccess(
  selfWeight: number,
  enemyWeight: number,
  baseFlee: number,
  fleeWeightFactor: number,
): number {
  const raw = baseFlee + fleeWeightFactor * (enemyWeight - selfWeight) / (enemyWeight + selfWeight);
  return clamp(raw, 0, 1);
}

// ---------------------------------------------------------------------------
// Массообмен (Арх. 7.4, GDD 7.1–7.2)
// ---------------------------------------------------------------------------

/**
 * Рассчитывает фактическую боевую потерю проигравшего.
 *
 * Номинальная потеря = weight * lossPct.
 * Масса не может опуститься ниже minWeight.
 *
 * @param weight   — текущая масса проигравшего (г)
 * @param lossPct  — доля потери (0.35)
 * @param minWeight — минимальная масса (100 г)
 * @returns фактическая потеря (положительное число)
 */
export function calcLoss(
  weight: number,
  lossPct: number,
  minWeight: number,
): number {
  const nominalLoss = weight * lossPct;
  // Не допускаем падение ниже минимальной массы
  const maxAllowedLoss = Math.max(0, weight - minWeight);
  // Округление вниз — в пользу проигравшего (GDD: масса в граммах — целое число)
  return Math.floor(Math.min(nominalLoss, maxAllowedLoss));
}

/**
 * Рассчитывает награду победителю.
 *
 * Единое правило (GDD 7.2): победитель получает gainRatio от фактической потери.
 * Остаток уходит в поглощение (sink).
 *
 * @param loss      — фактическая потеря проигравшего (г)
 * @param gainRatio — доля потери, уходящая победителю (0.90)
 * @returns награда победителю (г)
 */
export function calcGain(loss: number, gainRatio: number): number {
  // Округление стандартное (GDD: масса в граммах — целое число)
  return Math.round(loss * gainRatio);
}

// ---------------------------------------------------------------------------
// Налог за побег (GDD 7.4)
// ---------------------------------------------------------------------------

/**
 * Рассчитывает налог за побег.
 *
 * Налог взимается всегда при выборе flee, независимо от исхода.
 * Масса не может опуститься ниже minWeight.
 *
 * @param weight     — текущая масса беглеца (г)
 * @param fleeTaxPct — доля налога (0.05)
 * @param minWeight  — минимальная масса (100 г)
 * @returns сумма налога (г)
 */
export function calcFleeTax(
  weight: number,
  fleeTaxPct: number,
  minWeight: number,
): number {
  const tax = weight * fleeTaxPct;
  // Не допускаем падение ниже минимальной массы
  const maxAllowedTax = Math.max(0, weight - minWeight);
  // Округление вниз — в пользу игрока (GDD: масса в граммах — целое число)
  return Math.floor(Math.min(tax, maxAllowedTax));
}

// ---------------------------------------------------------------------------
// Порог удержания при defend (Арх. 7.4, GDD 7.3)
// ---------------------------------------------------------------------------

/**
 * Рассчитывает потерю защищающегося при defend в Лиге сюрпризов.
 *
 * Игрок с defend не может быть выбит из Лиги сюрпризов:
 * потеря ограничена порогом exitThreshold (300 г).
 * Также масса не может опуститься ниже minWeight.
 *
 * @param weight         — текущая масса защищающегося (г)
 * @param exitThreshold  — порог выхода из Лиги сюрпризов (300 г)
 * @param lossPct        — доля потери (0.35)
 * @param minWeight      — минимальная масса (100 г)
 * @returns фактическая потеря (положительное число)
 */
export function calcDefendHold(
  weight: number,
  exitThreshold: number,
  lossPct: number,
  minWeight: number,
): number {
  const nominalLoss = weight * lossPct;
  // Не опускаем ниже порога выхода из лиги
  const maxByThreshold = Math.max(0, weight - exitThreshold);
  // Не опускаем ниже минимальной массы
  const maxByMinWeight = Math.max(0, weight - minWeight);
  const actualLoss = Math.min(nominalLoss, maxByThreshold, maxByMinWeight);
  // Округление вниз — в пользу защищающегося (GDD: масса в граммах — целое число)
  return Math.floor(actualLoss);
}

// ---------------------------------------------------------------------------
// Подсказки риска и награды (TZ-Screens 1.2)
// ---------------------------------------------------------------------------

/** Уровень риска для отображения на UI */
export type RiskHint = 'low' | 'medium' | 'high';

/** Уровень награды для отображения на UI */
export type RewardHint = 'low' | 'medium' | 'high';

/**
 * Определяет подсказку уровня риска по шансу победы.
 *
 * @param winChance — шанс победы [0, 1]
 * @returns 'low' | 'medium' | 'high'
 */
export function getRiskHint(winChance: number): RiskHint {
  if (winChance >= 0.55) return 'low';
  if (winChance >= 0.35) return 'medium';
  return 'high';
}

/**
 * Определяет подсказку уровня награды по соотношению масс.
 *
 * Цель тяжелее → больше награда при победе.
 *
 * @param selfWeight   — масса игрока (г)
 * @param targetWeight — масса цели (г)
 * @returns 'low' | 'medium' | 'high'
 */
export function getRewardHint(selfWeight: number, targetWeight: number): RewardHint {
  if (targetWeight > selfWeight) return 'high';
  if (targetWeight >= selfWeight * 0.8) return 'medium';
  return 'low';
}
