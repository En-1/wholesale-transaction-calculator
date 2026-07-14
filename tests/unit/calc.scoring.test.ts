import { describe, it, expect } from 'vitest';
import { buildScoringMap, pickTier, buildTrancheSchedule } from '../../src/calc';
import type { ScoringRow, TermsRow } from '../../src/shared';

// Характеризационные тесты скоринг/траншевых хелперов ядра (фича 008-calc-core, Фаза 2, шаг 3).

const scoring: ScoringRow[] = [
  { 'Договор': 'ДКП', 'АналитическаяГруппа': 'Кольца', 'Сумма': '1000000', 'Скидка %': '5%' },
  { 'Договор': 'ДКП', 'АналитическаяГруппа': 'Кольца', 'Сумма': '500000', 'Скидка %': '3%' },
  { 'Договор': 'ДКП', 'Группа': 'Броши', 'Сумма': '200000', 'Скидка %': '2%' }, // fallback на Группа
  { 'Договор': 'Подряд', 'АналитическаяГруппа': 'Кольца', 'Сумма': '300000' },
  { 'Договор': 'Агентский', 'АналитическаяГруппа': 'Серьги', 'Сумма': '100000' },
  { 'Договор': 'ДКП', 'Сумма': '999' }, // без группы — пропускается
];

describe('buildScoringMap — фильтр по Договор, группировка, сортировка Сумма DESC', () => {
  it('ДКП: две группы, строка без группы пропущена', () => {
    const m = buildScoringMap(scoring, 'ДКП');
    expect([...m.keys()].sort()).toEqual(['Броши', 'Кольца']);
    // сортировка по Сумма DESC внутри группы
    expect(m.get('Кольца')!.map(s => s['Сумма'])).toEqual(['1000000', '500000']);
  });
  it('Подряд: только строки Подряд', () => {
    const m = buildScoringMap(scoring, 'Подряд');
    expect([...m.keys()]).toEqual(['Кольца']);
    expect(m.get('Кольца')!).toHaveLength(1);
  });
  it('Агентский: только строки Агентский', () => {
    const m = buildScoringMap(scoring, 'Агентский');
    expect([...m.keys()]).toEqual(['Серьги']);
  });
  it('несуществующий тип → пустая карта', () => {
    expect(buildScoringMap(scoring, 'ДКП').size).toBeGreaterThan(0);
    // @ts-expect-error — проверка пустого результата на невалидном типе
    expect(buildScoringMap(scoring, 'НетТакого').size).toBe(0);
  });
});

describe('pickTier — первый тир, чью границу Сумма достигает evalValue; иначе undefined', () => {
  const tiers = buildScoringMap(scoring, 'ДКП').get('Кольца')!; // [1000000, 500000]
  it('evalValue выше верхнего порога → верхний тир', () => {
    expect(pickTier(tiers, 1500000)?.['Сумма']).toBe('1000000');
  });
  it('evalValue между порогами → нижний подходящий', () => {
    expect(pickTier(tiers, 700000)?.['Сумма']).toBe('500000');
  });
  it('evalValue ниже минимума → undefined (fallback остаётся на call-site)', () => {
    expect(pickTier(tiers, 100000)).toBeUndefined();
  });
  it('пустой список → undefined', () => {
    expect(pickTier([], 999999)).toBeUndefined();
  });
});

describe('buildTrancheSchedule — {дни→сумма}; fallback весь amount на день 0', () => {
  it('без term → весь amount на день 0', () => {
    const m = buildTrancheSchedule(undefined, 1000);
    expect(m.get(0)).toBe(1000);
    expect(m.size).toBe(1);
  });
  it('term без активных траншей → весь amount на день 0', () => {
    const term: TermsRow = { 'Условия': 'x' };
    expect(buildTrancheSchedule(term, 500).get(0)).toBe(500);
  });
  it('два транша → раскладка по дням с долями', () => {
    const term: TermsRow = {
      'Транш 1 Доля': '30%', 'Транш 1 Дни': '0',
      'Транш 2 Доля': '70%', 'Транш 2 Дни': '30',
    };
    const m = buildTrancheSchedule(term, 1000);
    expect(m.get(0)).toBeCloseTo(300, 6);
    expect(m.get(30)).toBeCloseTo(700, 6);
  });
  it('два транша с одинаковыми днями суммируются', () => {
    const term: TermsRow = {
      'Транш 1 Доля': '30%', 'Транш 1 Дни': '10',
      'Транш 2 Доля': '20%', 'Транш 2 Дни': '10',
    };
    expect(buildTrancheSchedule(term, 1000).get(10)).toBeCloseTo(500, 6);
  });
  it('доля 0 не создаёт транш (и не мешает fallback, если все нули)', () => {
    const term: TermsRow = { 'Транш 1 Доля': '0%', 'Транш 1 Дни': '5' };
    const m = buildTrancheSchedule(term, 800);
    expect(m.get(0)).toBe(800);
  });
});
