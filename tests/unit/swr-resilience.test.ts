import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchAllSheets, SheetsFetchError, useApiStore } from '../../src/shared';
import { resetStores } from '../helpers/resetStores';

/**
 * Фаза 5, REQ-5.5 (US3, swr-onmount-only-no-revalidate): SWR-устойчивость fetchAllSheets.
 * - один retry с backoff при СЕТЕВОМ сбое (первый провал → второй ок → данные загружены);
 * - AbortController: при отменённом signal — тихий выход (нет setApiData, нет reportApiError, нет throw);
 * - диагностика по листам: non-OK лист → SheetsFetchError с {sheet,status} (вместо every(res.ok)).
 */

function okResponse(): Response {
  return { ok: true, status: 200, json: async () => ({ values: [] }) } as unknown as Response;
}

function statusResponse(status: number): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => ({ values: [] }) } as unknown as Response;
}

describe('Фаза 5 REQ-5.5 — SWR retry / abort / диагностика листов', () => {
  beforeEach(() => resetStores());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('сетевой сбой первой попытки → retry с backoff → данные загружены (fetch 2×5)', async () => {
    let calls = 0;
    const fetchMock = vi.fn(() => {
      calls++;
      // Первая попытка (5 запросов) — сетевой сбой; вторая (retry) — успех.
      return calls <= 5 ? Promise.reject(new TypeError('network down')) : Promise.resolve(okResponse());
    });
    vi.stubGlobal('fetch', fetchMock);
    const setApiData = vi.spyOn(useApiStore.getState(), 'setApiData');

    await fetchAllSheets();

    expect(fetchMock).toHaveBeenCalledTimes(10); // 5 провалившихся + 5 retry
    expect(setApiData).toHaveBeenCalledTimes(1); // после retry данные записаны
  });

  it('non-OK лист НЕ ретраится и даёт SheetsFetchError с {sheet,status}', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) =>
      Promise.resolve(String(input).includes('sheet=Scoring') ? statusResponse(500) : okResponse()),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchAllSheets()).rejects.toBeInstanceOf(SheetsFetchError);

    // Только одна попытка (non-OK не ретраится) — 5 запросов.
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(useApiStore.getState().isError).toBe(true);
  });

  it('SheetsFetchError.failed перечисляет упавшие листы со статусами', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes('sheet=Scoring')) return Promise.resolve(statusResponse(500));
        if (u.includes('sheet=Metal')) return Promise.resolve(statusResponse(404));
        return Promise.resolve(okResponse());
      }),
    );

    try {
      await fetchAllSheets();
      expect.unreachable('должен был бросить SheetsFetchError');
    } catch (err) {
      expect(err).toBeInstanceOf(SheetsFetchError);
      expect((err as SheetsFetchError).failed).toEqual([
        { sheet: 'Scoring', status: 500 },
        { sheet: 'Metal', status: 404 },
      ]);
    }
  });

  it('отменённый signal → тихий выход: нет setApiData/reportApiError, нет throw', async () => {
    const controller = new AbortController();
    controller.abort();

    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, init?: { signal?: AbortSignal }) =>
        init?.signal?.aborted
          ? Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
          : Promise.resolve(okResponse()),
      ),
    );
    const setApiData = vi.spyOn(useApiStore.getState(), 'setApiData');
    const reportApiError = vi.spyOn(useApiStore.getState(), 'reportApiError');

    await expect(fetchAllSheets(controller.signal)).resolves.toBeUndefined();

    expect(setApiData).not.toHaveBeenCalled();
    expect(reportApiError).not.toHaveBeenCalled();
    expect(useApiStore.getState().isError).toBe(false);
  });
});
