import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useDealActions,
  useAppStore,
  useConfirmStore,
  useWholesaleStore,
  useContractStore,
  useAgencyStore,
  type RowInputState,
  type ContractRowInputState,
  type AgencyRowInputState,
} from '../../src/shared';
import { resetStores } from '../helpers/resetStores';

/**
 * Фаза 5, REQ-5.4 (US2, решение №3): handleResetAll (через useDealActions) рефетчит справочники ВЕЗДЕ.
 * Ранее Опт при сбросе НЕ рефетчил (расхождение massaction-handlers-cloned-resetall-diverges). Проверяем
 * на всех трёх сторах: подтверждение → resetProfile + resetDeal + сброс фильтра + onExtraReset + fetch;
 * отмена → полный no-op. Затирание общего профиля — намеренно (решение №3).
 */

function okResponse(): Response {
  return { ok: true, status: 200, json: async () => ({ values: [] }) } as unknown as Response;
}

interface StoreDesc {
  name: string;
  seedRows: () => void;
  rowsEmpty: () => boolean;
  resetDeal: () => void;
}

const wholesale: StoreDesc = {
  name: 'Опт',
  seedRows: () => useWholesaleStore.getState().setRowInputs({ r1: { paymentTerm: '', manualDiscount: '', massPlan: '5', sumPlan: '' } as RowInputState }),
  rowsEmpty: () => Object.keys(useWholesaleStore.getState().rowInputs).length === 0,
  resetDeal: () => useWholesaleStore.getState().resetDeal(),
};
const contract: StoreDesc = {
  name: 'Подряд',
  seedRows: () => useContractStore.getState().setContractRowInputs({ r1: { manualDiscount: '', massPlan: '5', customLoss: '' } as ContractRowInputState }),
  rowsEmpty: () => Object.keys(useContractStore.getState().contractRowInputs).length === 0,
  resetDeal: () => useContractStore.getState().resetDeal(),
};
const agency: StoreDesc = {
  name: 'Агент',
  seedRows: () => useAgencyStore.getState().setAgencyRowInputs({ r1: { paymentTerm: '', manualDiscount: '', massPlan: '5', customLoss: '' } as AgencyRowInputState }),
  rowsEmpty: () => Object.keys(useAgencyStore.getState().agencyRowInputs).length === 0,
  resetDeal: () => useAgencyStore.getState().resetDeal(),
};

describe.each([wholesale, contract, agency])('Фаза 5 REQ-5.4 — reset рефетчит справочники ($name)', (d) => {
  let fetchSpy: ReturnType<typeof vi.fn>;
  let setFilterValue: ReturnType<typeof vi.fn>;
  let onExtraReset: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetStores();
    fetchSpy = vi.fn(() => Promise.resolve(okResponse()));
    vi.stubGlobal('fetch', fetchSpy);
    setFilterValue = vi.fn();
    onExtraReset = vi.fn();
    // Профиль клиента и активная сделка — засеяны (проверим затирание/рефетч).
    useAppStore.setState({ clientName: 'ООО Ромашка', clientInn: '7701234567' });
    d.seedRows();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function renderReset() {
    const table = { getColumn: () => ({ setFilterValue }) };
    return renderHook(() => useDealActions({ resetDeal: d.resetDeal, table, onExtraReset }));
  }

  it('подтверждение → рефетч справочников + очистка профиля/сделки/фильтра + onExtraReset', async () => {
    const { result } = renderReset();

    await act(async () => {
      const p = result.current.handleResetAll();
      // confirmDialog синхронно открыл диалог — подтверждаем.
      useConfirmStore.getState().onConfirm();
      await p;
    });

    // Решение №3: справочники рефетчатся (fetchAllSheets → fetch вызван).
    expect(fetchSpy).toHaveBeenCalled();
    // Профиль затёрт (намеренно, решение №3).
    expect(useAppStore.getState().clientName).toBe('');
    expect(useAppStore.getState().clientInn).toBe('');
    // Активная сделка очищена.
    expect(d.rowsEmpty()).toBe(true);
    // Фильтр группы сброшен и вкладко-локальный сброс вызван.
    expect(setFilterValue).toHaveBeenCalledWith('');
    expect(onExtraReset).toHaveBeenCalledTimes(1);
  });

  it('отмена диалога → полный no-op (нет рефетча, профиль и сделка целы)', async () => {
    const { result } = renderReset();

    await act(async () => {
      const p = result.current.handleResetAll();
      useConfirmStore.getState().onCancel();
      await p;
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(useAppStore.getState().clientName).toBe('ООО Ромашка');
    expect(d.rowsEmpty()).toBe(false);
    expect(setFilterValue).not.toHaveBeenCalled();
    expect(onExtraReset).not.toHaveBeenCalled();
  });
});
