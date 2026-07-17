import { describe, it, expect } from 'vitest';
import {
  clampLoss,
  metalPricePerGram,
  getBasePurity,
  getNds,
  extractNumberFromCell,
  buildRowKey,
} from '../../src/calc';
import type { ConstDict } from '../../src/shared';

// Характеризационные тесты чистых примитивов ядра (фича 008-calc-core, Фаза 2).
// Фиксируют ТЕКУЩЕЕ поведение (в т.ч. известные односторонние клэмпы) — не «правильное».

describe('clampLoss — двусторонний клэмп [0, 0.9999] (REQ-3.3, Фаза 3, фича 009; закрыт safeloss-one-sided-clamp)', () => {
  it.each([
    [0, 0],
    [0.5, 0.5],           // норма не меняется
    [0.9999, 0.9999],
    [0.99999, 0.9999],    // у самой 1 → верхняя граница (было: без изменений)
    [0.99995, 0.9999],    // REQ-3.3 край: у 1 → 0.9999
    [1, 0.9999],
    [1.5, 0.9999],
    [-0.3, 0],            // REQ-3.3: отрицательное → 0 (было: -0.3, искажало металл-компенсацию)
    [-0.5, 0],            // REQ-3.3 край: отрицательное → 0
  ])('clampLoss(%f) === %f', (input, expected) => {
    expect(clampLoss(input)).toBe(expected);
  });
});

describe('metalPricePerGram = (goldPrice/basePurity)*rowPurity', () => {
  it('585 база, 585 проба → цена золота', () => {
    expect(metalPricePerGram(5850, 585, 585)).toBe(5850);
  });
  it('999.9 база, 585 проба', () => {
    expect(metalPricePerGram(9999, 999.9, 585)).toBeCloseTo(5850, 6);
  });
});

describe('getBasePurity — Лом→585, иначе→999.9', () => {
  it.each([
    ['Лом', 585],
    ['Чистота', 999.9],
    ['', 999.9],
    ['что-то', 999.9],
  ])('getBasePurity(%s) === %f', (input, expected) => {
    expect(getBasePurity(input)).toBe(expected);
  });
});

describe('getNds — parseNum(НДС Россия) || 1.2 (только где fallback уже есть)', () => {
  it('пустой справочник → fallback 1.2', () => {
    expect(getNds({} as ConstDict)).toBe(1.2);
  });
  it('пустая строка → fallback 1.2', () => {
    expect(getNds({ 'НДС Россия': '' })).toBe(1.2);
  });
  it("'0' → fallback 1.2 (||)", () => {
    expect(getNds({ 'НДС Россия': '0' })).toBe(1.2);
  });
  it("'1.15' → 1.15", () => {
    expect(getNds({ 'НДС Россия': '1.15' })).toBe(1.15);
  });
  it("'1,2' (запятая) → 1.2", () => {
    expect(getNds({ 'НДС Россия': '1,2' })).toBe(1.2);
  });
});

describe('extractNumberFromCell — формульная/ошибочная/простая ячейка', () => {
  it('undefined/null → 0', () => {
    expect(extractNumberFromCell(undefined)).toBe(0);
    expect(extractNumberFromCell(null)).toBe(0);
    expect(extractNumberFromCell({ value: null })).toBe(0);
    expect(extractNumberFromCell({ value: undefined })).toBe(0);
  });
  it('простое число', () => {
    expect(extractNumberFromCell({ value: 12.5 })).toBe(12.5);
  });
  it('строка с запятой/пробелами → parseNum', () => {
    expect(extractNumberFromCell({ value: '1 234,56' })).toBe(1234.56);
  });
  it('формульная ячейка { result } → result', () => {
    expect(extractNumberFromCell({ value: { result: 42 } })).toBe(42);
  });
  it('формульная ячейка { result: null } → 0 (?? 0)', () => {
    expect(extractNumberFromCell({ value: { result: null } })).toBe(0);
  });
  it('ошибочная ячейка { error } → 0', () => {
    expect(extractNumberFromCell({ value: { error: '#DIV/0!' } })).toBe(0);
  });
});

describe('buildRowKey — `${metal}_${group}`', () => {
  it.each([
    ['Золото 585', 'Кольца', 'Золото 585_Кольца'],
    ['Серебро 925', 'Броши', 'Серебро 925_Броши'],
  ])('buildRowKey(%s, %s) === %s', (metal, group, expected) => {
    expect(buildRowKey(metal, group)).toBe(expected);
  });
});
