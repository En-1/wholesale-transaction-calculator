import { describe, it, expect } from 'vitest';
import {
  parseNum,
  parsePercent,
  parseUserInputPercent,
  parseRuDate,
  isNotZeroGroup,
  formatMoney,
  formatMoneyPlain,
  formatNumStr,
  formatPercent,
  formatScoringValue,
  extractValuesMatrix,
  parseKeyedTable,
} from '../../src/shared';

describe('parseNum (src/shared.tsx:2067)', () => {
  it.each([
    [undefined, 0],
    [null, 0],
    ['', 0],
    [5, 5],
    [-3.2, -3.2],
    ['12.5', 12.5],
    ['12,5', 12.5],
    ['1 234', 1234],
    ['1 234,56', 1234.56],
    ['abc', 0],
    ['   ', 0],
  ])('parseNum(%o) === %d', (input, expected) => {
    expect(parseNum(input)).toBe(expected);
  });
});

describe('parsePercent (src/shared.tsx:2075) — инвариант единиц процентов (решение №5)', () => {
  it('parsePercent("25%") и parsePercent("0.25") равны и оба 0.25', () => {
    expect(parsePercent('25%')).toBe(0.25);
    expect(parsePercent('0.25')).toBe(0.25);
    expect(parsePercent('25%')).toBe(parsePercent('0.25'));
  });

  it.each([
    [undefined, 0],
    [null, 0],
    ['', 0],
    ['25%', 0.25],
    ['0.25', 0.25],
    ['0,25', 0.25],
    ['13%', 0.13],
    [0.25, 0.25],
    [25, 0.25],
    ['abc', 0],
  ])('parsePercent(%o) === %s', (input, expected) => {
    expect(parsePercent(input)).toBe(expected);
  });

  it('на границе "1" неоднозначен — задокументированный факт (id находки parsepercent-ambiguous-at-one), не чинится', () => {
    // val>1 делится на 100; val===1 (не строго больше) — НЕ делится. Заморожено как есть.
    expect(parsePercent(1)).toBe(1);
    expect(parsePercent('1')).toBe(1);
    expect(parsePercent(1.01)).toBeCloseTo(0.0101);
  });

  it('контракт данных: голое "25" в справочнике не встречается (решение №5) — но если бы встретилось, эвристика num>1 всё равно даёт 0.25', () => {
    expect(parsePercent('25')).toBe(0.25);
  });
});

describe('parseUserInputPercent (src/shared.tsx:2085) — всегда делит на 100, без верхней границы', () => {
  it.each([
    [undefined, 0],
    [null, 0],
    ['', 0],
    ['25', 0.25],
    ['25%', 0.25],
    ['12,5', 0.125],
    ['-10', -0.1],
    ['abc', 0],
  ])('parseUserInputPercent(%o) === %s', (input, expected) => {
    expect(parseUserInputPercent(input)).toBeCloseTo(expected as number);
  });

  it('известный баг manual-discount-unclamped: ввод "150" даёт 1.5 без верхнего клэмпа (клэмп — на вызывающей стороне, не здесь)', () => {
    expect(parseUserInputPercent('150')).toBeCloseTo(1.5);
  });
});

describe('parseRuDate (src/shared.tsx:2054) — чистая функция от строки, не от текущей даты', () => {
  it.each([
    ['', 0],
    ['abc', 0],
    ['13.01.2026', new Date(2026, 0, 13).getTime()],
    ['2026-01-13', new Date(2026, 0, 13).getTime()],
  ])('parseRuDate(%o) === %d', (input, expected) => {
    expect(parseRuDate(input)).toBe(expected);
  });
});

describe('isNotZeroGroup (src/shared.tsx:2092)', () => {
  it.each([
    [undefined, false],
    [null, false],
    ['', false],
    ['   ', false],
    ['0', false],
    ['0.0', false],
    ['0,0', false],
    ['-', false],
    ['5', true],
    ['Массовка', true],
  ])('isNotZeroGroup(%o) === %s', (input, expected) => {
    expect(isNotZeroGroup(input)).toBe(expected);
  });
});

describe('formatMoney (src/shared.tsx:2102) — ru-RU currency, U+00A0 как разделитель тысяч', () => {
  it.each([
    [1234.56, '1 235 ₽'],
    [0, '0 ₽'],
    [-500, '-500 ₽'],
    [1000000, '1 000 000 ₽'],
  ])('formatMoney(%d) === %j', (input, expected) => {
    expect(formatMoney(input)).toBe(expected);
  });
});

describe('formatNumStr (src/shared.tsx:2110)', () => {
  it.each([
    [1234.56, '1 234,56'],
    [0, '0'],
    [-500, '-500'],
  ])('formatNumStr(%d) === %j', (input, expected) => {
    expect(formatNumStr(input)).toBe(expected);
  });
});

describe('formatMoneyPlain (Фаза 4) — деньги без символа, округление до рубля (единый форматтер PDF/XLSX/экран)', () => {
  it.each([1234.56, 1234.4, 0, -500, 1000000])(
    'formatMoneyPlain(%d): без символа ₽, то же округление, что у formatMoney',
    (input) => {
      const plain = formatMoneyPlain(input);
      expect(plain).not.toContain('₽');
      expect(plain).toBe(formatMoney(input).replace(/\s?₽$/, '')); // числовая часть formatMoney (разделитель U+00A0)
    },
  );
  it('округляет до рубля (1234.56 → 1235, 1234.4 → 1234)', () => {
    expect(formatMoneyPlain(1234.56).replace(/\D/g, '')).toBe('1235');
    expect(formatMoneyPlain(1234.4).replace(/\D/g, '')).toBe('1234');
  });
});

describe('formatPercent (src/shared.tsx:2116) — ожидает долю [0,1], не путать с parsePercent', () => {
  it.each([
    [0.25, '25.0%'],
    [0, '0.0%'],
    [1, '100.0%'],
    [25, '2500.0%'],
  ])('formatPercent(%d) === %j', (input, expected) => {
    expect(formatPercent(input)).toBe(expected);
  });
});

describe('formatScoringValue (src/shared.tsx:2120)', () => {
  it.each([
    [0, '-'],
    [0.00005, '-'],
    [0.05, '+ 5.0%'],
    [-0.05, '5.0%'],
  ])('formatScoringValue(%d) === %j', (input, expected) => {
    expect(formatScoringValue(input)).toBe(expected);
  });
});

describe('extractValuesMatrix (src/shared.tsx:243)', () => {
  it.each([
    [null, []],
    [42, []],
    [['a', 'b'], []],
    [{}, []],
    [{ values: 'not-an-array' }, []],
  ])('extractValuesMatrix(%j) === []', (input, expected) => {
    expect(extractValuesMatrix(input)).toEqual(expected);
  });

  it('приводит ячейки к строкам, null/undefined -> ""', () => {
    const input = { values: [[1, 'a', null, undefined], [2]] };
    expect(extractValuesMatrix(input)).toEqual([['1', 'a', '', ''], ['2']]);
  });
});

describe('parseKeyedTable (src/shared.tsx:271)', () => {
  it('таблица короче 2 строк -> []', () => {
    expect(parseKeyedTable([])).toEqual([]);
    expect(parseKeyedTable([['A', 'B']])).toEqual([]);
  });

  it('строит объекты по заголовкам первой строки', () => {
    const table = [
      ['A', 'B'],
      ['1', '2'],
      ['3', '4'],
    ];
    expect(parseKeyedTable(table)).toEqual([
      { A: '1', B: '2' },
      { A: '3', B: '4' },
    ]);
  });

  it('пропускает столбцы с пустым заголовком', () => {
    const table = [
      ['A', '', 'C'],
      ['1', '2', '3'],
    ];
    expect(parseKeyedTable(table)).toEqual([{ A: '1', C: '3' }]);
  });
});
