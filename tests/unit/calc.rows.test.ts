import { describe, it, expect } from 'vitest';
import { buildCalculatorRows } from '../../src/calc';
import type { ExportRow } from '../../src/shared';

// Характеризационный тест buildCalculatorRows (фича 008-calc-core, Фаза 2, шаг 4).
// Опт = суперсет (серебро+бриллианты, diamondsFirst); Подряд/Агент = без них.

const exportData: ExportRow[] = [
  { 'Металл': 'Золото', 'Проба': '585', 'АналитическаяГруппа': 'Кольца', 'Группа прайс': 'ГК', 'ГруппаРарус': 'РК' },
  { 'Металл': 'Золото', 'Проба': '375', 'АналитическаяГруппа': 'Серьги', 'Группа прайс': 'ГС', 'ГруппаРарус': 'РС' },
  { 'Металл': 'Серебро', 'Проба': '925', 'АналитическаяГруппа': 'Броши', 'Группа прайс': 'ГБ', 'ГруппаРарус': 'РБ' },
  { 'Металл': 'Золото', 'Проба': '585', 'АналитическаяГруппа': 'Бриллианты', 'Группа прайс': 'ГД', 'ГруппаРарус': 'РД' },
];

const selectedMetals = ['Золото 585', 'Золото 375', 'Серебро 925'];

describe('buildCalculatorRows — опции Опт (серебро+бриллианты, diamondsFirst)', () => {
  const rows = buildCalculatorRows(exportData, {
    selectedMetals,
    grouping: 'Аналитическая группа',
    includeSilver: true,
    includeDiamonds: true,
    metalOrder: { 'Золото 585': 1, 'Золото 375': 2, 'Серебро 925': 3 },
    diamondsFirst: true,
  });
  it('включает серебро и бриллианты (4 строки)', () => {
    expect(rows).toHaveLength(4);
  });
  it('порядок: 585 (Бриллианты первыми), затем 375, затем серебро 925', () => {
    expect(rows.map(r => r.id)).toEqual([
      'Золото 585_Бриллианты',
      'Золото 585_Кольца',
      'Золото 375_Серьги',
      'Серебро 925_Броши',
    ]);
  });
});

describe('buildCalculatorRows — опции Подряд/Агент (без серебра/бриллиантов)', () => {
  const rows = buildCalculatorRows(exportData, {
    selectedMetals,
    grouping: 'Аналитическая группа',
    includeSilver: false,
    includeDiamonds: false,
    metalOrder: { 'Золото 585': 1, 'Золото 375': 2 },
    diamondsFirst: false,
  });
  it('исключает серебро и бриллианты (2 строки)', () => {
    expect(rows).toHaveLength(2);
  });
  it('порядок: 585 Кольца, затем 375 Серьги (без diamondsFirst)', () => {
    expect(rows.map(r => r.id)).toEqual(['Золото 585_Кольца', 'Золото 375_Серьги']);
  });
});

describe('buildCalculatorRows — группировка по прайсовой группе меняет ключ', () => {
  it('grouping «Прайсовая группа» → groupName = Группа прайс', () => {
    const rows = buildCalculatorRows(exportData, {
      selectedMetals,
      grouping: 'Прайсовая группа',
      includeSilver: false,
      includeDiamonds: false,
      metalOrder: { 'Золото 585': 1, 'Золото 375': 2 },
      diamondsFirst: false,
    });
    expect(rows.map(r => r.groupName).sort()).toEqual(['ГК', 'ГС']);
  });
});
