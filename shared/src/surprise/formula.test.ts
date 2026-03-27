// ============================================================================
// Тесты боевых формул — Арена Сюрпризов
// Проверка бизнес-правил из GDD 7–8 и Архитектуры 7.2–7.4
// ============================================================================

import { describe, it, expect } from 'vitest';
import {
  calcWinChance,
  calcFleeSuccess,
  calcLoss,
  calcGain,
  calcFleeTax,
  calcDefendHold,
  getRiskHint,
  getRewardHint,
} from './formula';

// ---------------------------------------------------------------------------
// Параметры из balance.json
// ---------------------------------------------------------------------------
const MIN_CHANCE = 0.025;
const K = 1.0;
const ACTION_SHIFT_AA = 0.0;
const ACTION_SHIFT_AD = -0.30;
const BASE_FLEE = 0.40;
const FLEE_WEIGHT_FACTOR = 0.30;
const LOSS_PCT = 0.35;
const GAIN_RATIO = 0.90;
const FLEE_TAX_PCT = 0.05;
const MIN_WEIGHT = 100;
const EXIT_THRESHOLD = 300;

// ---------------------------------------------------------------------------
// calcWinChance — формула сигмоиды (Арх. 7.2, GDD 8)
// ---------------------------------------------------------------------------
describe('calcWinChance', () => {
  it('при равной массе и actionShift=0 шанс ≈ 0.5', () => {
    const chance = calcWinChance(500, 500, ACTION_SHIFT_AA, MIN_CHANCE, K);
    expect(chance).toBeCloseTo(0.5, 2);
  });

  it('более тяжёлый нападающий имеет шанс > 0.5', () => {
    const chance = calcWinChance(800, 500, ACTION_SHIFT_AA, MIN_CHANCE, K);
    expect(chance).toBeGreaterThan(0.5);
  });

  it('более лёгкий нападающий имеет шанс < 0.5', () => {
    const chance = calcWinChance(300, 500, ACTION_SHIFT_AA, MIN_CHANCE, K);
    expect(chance).toBeLessThan(0.5);
  });

  it('шанс никогда не ниже minChance', () => {
    // Очень лёгкий против очень тяжёлого
    const chance = calcWinChance(100, 10000, ACTION_SHIFT_AA, MIN_CHANCE, K);
    expect(chance).toBeGreaterThanOrEqual(MIN_CHANCE);
  });

  it('шанс никогда не выше 1 - minChance', () => {
    // Очень тяжёлый против очень лёгкого
    const chance = calcWinChance(10000, 100, ACTION_SHIFT_AA, MIN_CHANCE, K);
    expect(chance).toBeLessThanOrEqual(1 - MIN_CHANCE);
  });

  it('defend-сдвиг (actionShiftAD = -0.30) снижает шанс нападающего', () => {
    const chanceAA = calcWinChance(500, 500, ACTION_SHIFT_AA, MIN_CHANCE, K);
    const chanceAD = calcWinChance(500, 500, ACTION_SHIFT_AD, MIN_CHANCE, K);
    // При равных массах: AD даёт защитнику бонус ≈ +7.5 п.п.
    expect(chanceAD).toBeLessThan(chanceAA);
    // Проверяем конкретное значение: при равных массах и AD-сдвиге шанс ≈ 0.425
    expect(chanceAD).toBeCloseTo(0.425, 2);
  });

  it('результат симметричен: шанс A vs B + шанс B vs A ≈ 1 (при actionShift=0)', () => {
    const chanceAB = calcWinChance(700, 400, ACTION_SHIFT_AA, MIN_CHANCE, K);
    const chanceBA = calcWinChance(400, 700, ACTION_SHIFT_AA, MIN_CHANCE, K);
    // Сумма должна быть ≈ 1 (с учётом сжатия диапазона minChance)
    expect(chanceAB + chanceBA).toBeCloseTo(1, 5);
  });
});

// ---------------------------------------------------------------------------
// calcFleeSuccess — шанс побега (Арх. 7.3, GDD 7.4)
// ---------------------------------------------------------------------------
describe('calcFleeSuccess', () => {
  it('при равных массах шанс ≈ baseFlee', () => {
    const chance = calcFleeSuccess(500, 500, BASE_FLEE, FLEE_WEIGHT_FACTOR);
    expect(chance).toBeCloseTo(BASE_FLEE, 5);
  });

  it('лёгкий беглец против тяжёлого: шанс > baseFlee', () => {
    const chance = calcFleeSuccess(300, 700, BASE_FLEE, FLEE_WEIGHT_FACTOR);
    expect(chance).toBeGreaterThan(BASE_FLEE);
  });

  it('тяжёлый беглец против лёгкого: шанс < baseFlee', () => {
    const chance = calcFleeSuccess(700, 300, BASE_FLEE, FLEE_WEIGHT_FACTOR);
    expect(chance).toBeLessThan(BASE_FLEE);
  });

  it('результат не ниже 0', () => {
    // Очень тяжёлый беглец — шанс может уйти в минус до clamp
    const chance = calcFleeSuccess(10000, 100, BASE_FLEE, FLEE_WEIGHT_FACTOR);
    expect(chance).toBeGreaterThanOrEqual(0);
  });

  it('результат не выше 1', () => {
    // Очень лёгкий беглец — шанс может превысить 1 до clamp
    const chance = calcFleeSuccess(100, 10000, BASE_FLEE, FLEE_WEIGHT_FACTOR);
    expect(chance).toBeLessThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// calcLoss — потеря проигравшего (GDD 7.1)
// ---------------------------------------------------------------------------
describe('calcLoss', () => {
  it('номинальная потеря = weight * lossPct', () => {
    const loss = calcLoss(1000, LOSS_PCT, MIN_WEIGHT);
    expect(loss).toBeCloseTo(350, 5);
  });

  it('не допускает падение ниже minWeight', () => {
    // Масса 120: номинал = 42, но допустимо лишь 20 (120 - 100)
    const loss = calcLoss(120, LOSS_PCT, MIN_WEIGHT);
    expect(loss).toBe(20);
  });

  it('при массе = minWeight потеря = 0', () => {
    const loss = calcLoss(MIN_WEIGHT, LOSS_PCT, MIN_WEIGHT);
    expect(loss).toBe(0);
  });

  it('при массе чуть выше minWeight потеря ограничена', () => {
    const loss = calcLoss(101, LOSS_PCT, MIN_WEIGHT);
    expect(loss).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// calcGain — награда победителю (GDD 7.2)
// ---------------------------------------------------------------------------
describe('calcGain', () => {
  it('награда = потеря * gainRatio', () => {
    const gain = calcGain(350, GAIN_RATIO);
    expect(gain).toBeCloseTo(315, 5);
  });

  it('при нулевой потере награда = 0', () => {
    const gain = calcGain(0, GAIN_RATIO);
    expect(gain).toBe(0);
  });

  it('пример из GDD: 100г потеря → 90г награда', () => {
    const gain = calcGain(100, GAIN_RATIO);
    expect(gain).toBeCloseTo(90, 5);
  });
});

// ---------------------------------------------------------------------------
// calcFleeTax — налог за побег (GDD 7.4)
// ---------------------------------------------------------------------------
describe('calcFleeTax', () => {
  it('налог = weight * fleeTaxPct', () => {
    const tax = calcFleeTax(1000, FLEE_TAX_PCT, MIN_WEIGHT);
    expect(tax).toBeCloseTo(50, 5);
  });

  it('не допускает падение ниже minWeight', () => {
    // Масса 102: налог 5.1 → но допустимо лишь 2
    const tax = calcFleeTax(102, FLEE_TAX_PCT, MIN_WEIGHT);
    expect(tax).toBe(2);
  });

  it('при массе = minWeight налог = 0', () => {
    const tax = calcFleeTax(MIN_WEIGHT, FLEE_TAX_PCT, MIN_WEIGHT);
    expect(tax).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// calcDefendHold — порог удержания при defend (Арх. 7.4, GDD 7.3)
// ---------------------------------------------------------------------------
describe('calcDefendHold', () => {
  it('пример из GDD: 400г защитник теряет max 100г (до порога 300г)', () => {
    const loss = calcDefendHold(400, EXIT_THRESHOLD, LOSS_PCT, MIN_WEIGHT);
    // Номинальная потеря: 400 * 0.35 = 140, но ограничена: 400 - 300 = 100
    expect(loss).toBe(100);
  });

  it('при массе > exitThreshold и номинальной потере < запаса — полная потеря', () => {
    // 310г: номинал = 108.5, запас = 10 → ограничена порогом
    const loss = calcDefendHold(310, EXIT_THRESHOLD, LOSS_PCT, MIN_WEIGHT);
    expect(loss).toBe(10);
  });

  it('при массе = exitThreshold потеря = 0', () => {
    const loss = calcDefendHold(EXIT_THRESHOLD, EXIT_THRESHOLD, LOSS_PCT, MIN_WEIGHT);
    expect(loss).toBe(0);
  });

  it('при массе < exitThreshold потеря = 0', () => {
    const loss = calcDefendHold(250, EXIT_THRESHOLD, LOSS_PCT, MIN_WEIGHT);
    expect(loss).toBe(0);
  });

  it('не опускает ниже minWeight', () => {
    // exitThreshold ниже minWeight — minWeight должен быть более строгим ограничением
    const loss = calcDefendHold(150, 50, LOSS_PCT, MIN_WEIGHT);
    // Номинал: 52.5, запас по порогу: 100, запас по minWeight: 50
    expect(loss).toBe(50);
  });

  it('при большой массе и номинальной потере меньше запаса', () => {
    // 1000г: номинал = 350, запас по порогу = 700 → полная номинальная потеря
    const loss = calcDefendHold(1000, EXIT_THRESHOLD, LOSS_PCT, MIN_WEIGHT);
    expect(loss).toBe(350);
  });

  it('награда рассчитывается от фактической потери (пример из GDD)', () => {
    // 400г → потеря 100г → награда 90г
    const loss = calcDefendHold(400, EXIT_THRESHOLD, LOSS_PCT, MIN_WEIGHT);
    const gain = calcGain(loss, GAIN_RATIO);
    expect(gain).toBeCloseTo(90, 5);
  });
});

// ---------------------------------------------------------------------------
// getRiskHint — подсказка риска (TZ-Screens 1.2)
// ---------------------------------------------------------------------------
describe('getRiskHint', () => {
  it('winChance >= 0.55 → low', () => {
    expect(getRiskHint(0.55)).toBe('low');
    expect(getRiskHint(0.80)).toBe('low');
    expect(getRiskHint(0.975)).toBe('low');
  });

  it('0.35 <= winChance < 0.55 → medium', () => {
    expect(getRiskHint(0.35)).toBe('medium');
    expect(getRiskHint(0.45)).toBe('medium');
    expect(getRiskHint(0.549)).toBe('medium');
  });

  it('winChance < 0.35 → high', () => {
    expect(getRiskHint(0.34)).toBe('high');
    expect(getRiskHint(0.10)).toBe('high');
    expect(getRiskHint(0.025)).toBe('high');
  });
});

// ---------------------------------------------------------------------------
// getRewardHint — подсказка награды (TZ-Screens 1.2)
// ---------------------------------------------------------------------------
describe('getRewardHint', () => {
  it('цель тяжелее → high', () => {
    expect(getRewardHint(400, 500)).toBe('high');
    expect(getRewardHint(100, 101)).toBe('high');
  });

  it('цель в пределах ±20% → medium', () => {
    expect(getRewardHint(500, 500)).toBe('medium');
    expect(getRewardHint(500, 400)).toBe('medium');
    // Ровно 80% — граница medium
    expect(getRewardHint(500, 400)).toBe('medium');
  });

  it('цель легче 80% от игрока → low', () => {
    expect(getRewardHint(500, 399)).toBe('low');
    expect(getRewardHint(1000, 700)).toBe('low');
  });

  it('граничный случай: targetWeight = selfWeight * 0.8 → medium', () => {
    expect(getRewardHint(1000, 800)).toBe('medium');
  });

  it('граничный случай: targetWeight чуть ниже selfWeight * 0.8 → low', () => {
    expect(getRewardHint(1000, 799)).toBe('low');
  });
});
