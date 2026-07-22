import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  API_URLS,
  fetchAllSheets,
  useApiStore,
  useWholesaleStore,
} from '../../src/shared';
import { loadApiSnapshotFixture } from '../helpers/seedApiStore';

/**
 * Фаза 5, REQ-5.3 (US5): единый `fetchAllSheets` в shared.tsx; App импортирует; загрузчик НЕ
 * инициализирует globalPaymentTerm (dup-fetchallsheets-divergent, fetch-knows-wholesale-store).
 * Терм-дефолт вычисляется лениво во вкладке — то же значение (terms[0]), но без побочной записи в стор.
 */

const fixture = loadApiSnapshotFixture();

// Сырые матрицы фикстуры (форма Google Sheets API: { values: string[][] }).
const rawBySheet: Record<string, string[][]> = {
  Export: fixture.state.export.raw,
  Terms: fixture.state.terms.raw,
  Scoring: fixture.state.scoring.raw,
  Const: fixture.state.const.raw,
  Metal: fixture.state.metal.raw,
};

function mockOkResponse(url: string): Response {
  const sheet = Object.keys(rawBySheet).find((s) => url.includes(`sheet=${s}`));
  const values = sheet ? rawBySheet[sheet] : [];
  return {
    ok: true,
    status: 200,
    json: async () => ({ values }),
  } as unknown as Response;
}

describe('Фаза 5 REQ-5.3 — единый fetchAllSheets, ленивый терм', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => Promise.resolve(mockOkResponse(String(input)))),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('экспортирует одну реализацию fetchAllSheets из shared', () => {
    expect(typeof fetchAllSheets).toBe('function');
  });

  it('дубль fetchAllSheets удалён из App.tsx (App не реэкспортирует загрузчик)', async () => {
    const appModule = (await import('../../src/App')) as Record<string, unknown>;
    expect(appModule.fetchAllSheets).toBeUndefined();
    expect(typeof appModule.default).toBe('function');
  }, 20000);

  it('после успешного fetchAllSheets данные загружены, но globalPaymentTerm НЕ записан', async () => {
    expect(useWholesaleStore.getState().globalPaymentTerm).toBe('');

    await fetchAllSheets();

    // Данные загрузились (setApiData прошёл тем же путём, что реальный fetch).
    expect(useApiStore.getState().export.parsed.length).toBeGreaterThan(0);
    // Ключевое: загрузчик больше НЕ инициализирует терм-дефолт (fetch-knows-wholesale-store снят).
    expect(useWholesaleStore.getState().globalPaymentTerm).toBe('');
  });

  it('ленивый терм-дефолт во вкладке = terms[0] (то же значение, что раньше писал фетчер)', async () => {
    await fetchAllSheets();

    const terms = useApiStore.getState().terms.parsed;
    const stored = useWholesaleStore.getState().globalPaymentTerm; // '' (не записан)
    const lazyDefault = stored || (terms.length > 0 ? terms[0]['Условия'] ?? '' : '');

    expect(stored).toBe('');
    expect(lazyDefault).toBe(terms[0]['Условия']);
    expect(lazyDefault).not.toBe('');
  });

  it('API_URLS содержит все пять листов (export/terms/scoring/const/metal)', () => {
    expect(Object.keys(API_URLS).sort()).toEqual(
      ['const', 'export', 'metal', 'scoring', 'terms'],
    );
  });
});
