import { describe, it, expect } from 'vitest';
import {
  discountForTargetPrice,
  wholesaleDiscountForMargin,
  contractDiscountForMargin,
  agencyDiscountForMargin,
  calculateGoldPrice,
} from '../../src/calc';
import type { ConstDict } from '../../src/shared';

// Характеризационные тесты обратных формул (фича 008-calc-core, Фаза 2, шаг 6).

describe('discountForTargetPrice — 1 - target/base (база>0, иначе 0)', () => {
  it('base>0', () => {
    expect(discountForTargetPrice(4000, 5000)).toBeCloseTo(0.2, 6);
  });
  it('base=0 → 0', () => {
    expect(discountForTargetPrice(4000, 0)).toBe(0);
  });
});

describe('wholesaleDiscountForMargin — Опт', () => {
  it('baseRevenue>0', () => {
    // 1 - ((30000/0.8)*1.2/50000) = 1 - 0.9 = 0.1
    expect(wholesaleDiscountForMargin(30000, 50000, 1.2, 0.2)).toBeCloseTo(0.1, 6);
  });
  it('baseRevenue=0 → 0', () => {
    expect(wholesaleDiscountForMargin(30000, 0, 1.2, 0.2)).toBe(0);
  });
});

describe('contractDiscountForMargin — Подряд (две ветки)', () => {
  it('withMetal=false', () => {
    // 1 - (500 - 200*0.5)/(1000*0.5) = 1 - 0.8 = 0.2
    expect(contractDiscountForMargin(500, 1000, 200, 300, 0.5, false)).toBeCloseTo(0.2, 6);
  });
  it('withMetal=true', () => {
    // 1 - (500 - 200 + 0.5*(200+300))/(1000*0.5) = 1 - 550/500 = -0.1
    expect(contractDiscountForMargin(500, 1000, 200, 300, 0.5, true)).toBeCloseTo(-0.1, 6);
  });
  it('Rw=0 → 0', () => {
    expect(contractDiscountForMargin(500, 0, 200, 300, 0.5, false)).toBe(0);
  });
});

describe('agencyDiscountForMargin — Агент', () => {
  it('Rw>0', () => {
    // 1 - (500 - 200*0.5)/(1000*0.5) = 0.2
    expect(agencyDiscountForMargin(500, 1000, 200, 0.5)).toBeCloseTo(0.2, 6);
  });
  it('Rw=0 → 0 (агентский делитель НДС без fallback обрабатывается на call-site)', () => {
    expect(agencyDiscountForMargin(500, 0, 200, 0.5)).toBe(0);
  });
});

describe('calculateGoldPrice — цена золота по типу', () => {
  const c: ConstDict = { 'Золото (585)': '5000', 'НДС Россия': '1.2' };
  it("gold585=0 → ''", () => {
    expect(calculateGoldPrice({ 'Золото (585)': '0' }, 'Лом')).toBe('');
  });
  it("'Лом' → gold585*nds", () => {
    expect(calculateGoldPrice(c, 'Лом')).toBe(String(5000 * 1.2));
  });
  it("'Чистота' → (gold585*nds/585)*999.9", () => {
    expect(parseFloat(calculateGoldPrice(c, 'Чистота'))).toBeCloseTo((5000 * 1.2 / 585) * 999.9, 4);
  });
  it('пустой НДС → fallback 1.2 (getNds)', () => {
    expect(calculateGoldPrice({ 'Золото (585)': '5000' }, 'Лом')).toBe(String(5000 * 1.2));
  });
});
