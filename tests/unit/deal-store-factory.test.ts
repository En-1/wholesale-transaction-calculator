import { beforeEach, describe, expect, it } from 'vitest';
import {
  useWholesaleStore,
  useContractStore,
  useAgencyStore,
  type RowInputState,
  type ContractRowInputState,
  type AgencyRowInputState,
} from '../../src/shared';
import { resetStores } from '../helpers/resetStores';

/**
 * Фаза 5, REQ-5.1 (US6): три deal-стора построены через createDealStore. Проверяем, что общий каркас
 * (past/future/pushHistory/undo/redo/applyGlobalMass/pruneOrphans) ведёт себя ДОСЛОВНО как прежние три
 * копии на всех трёх сторах (deal-store-boilerplate-x3). Формулы (applyMassAction) — под golden reverse-margin.
 */

interface StoreDesc<TInput extends { massPlan: string }> {
  name: string;
  getRows: () => Record<string, TInput>;
  setRows: (rows: Record<string, TInput>) => void;
  getPast: () => Record<string, TInput>[];
  getFuture: () => Record<string, TInput>[];
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  applyGlobalMass: (ids: string[], mass: string) => void;
  pruneOrphans: (ids: string[]) => void;
  mkInput: (massPlan: string) => TInput;
}

const wholesale: StoreDesc<RowInputState> = {
  name: 'Опт (useWholesaleStore)',
  getRows: () => useWholesaleStore.getState().rowInputs,
  setRows: (rows) => useWholesaleStore.getState().setRowInputs(rows),
  getPast: () => useWholesaleStore.getState().past,
  getFuture: () => useWholesaleStore.getState().future,
  pushHistory: () => useWholesaleStore.getState().pushHistory(),
  undo: () => useWholesaleStore.getState().undo(),
  redo: () => useWholesaleStore.getState().redo(),
  applyGlobalMass: (ids, mass) => useWholesaleStore.getState().applyGlobalMass(ids, mass),
  pruneOrphans: (ids) => useWholesaleStore.getState().pruneOrphans(ids),
  mkInput: (massPlan) => ({ paymentTerm: '', manualDiscount: '', massPlan, sumPlan: '' }),
};

const contract: StoreDesc<ContractRowInputState> = {
  name: 'Подряд (useContractStore)',
  getRows: () => useContractStore.getState().contractRowInputs,
  setRows: (rows) => useContractStore.getState().setContractRowInputs(rows),
  getPast: () => useContractStore.getState().past,
  getFuture: () => useContractStore.getState().future,
  pushHistory: () => useContractStore.getState().pushHistory(),
  undo: () => useContractStore.getState().undo(),
  redo: () => useContractStore.getState().redo(),
  applyGlobalMass: (ids, mass) => useContractStore.getState().applyGlobalMass(ids, mass),
  pruneOrphans: (ids) => useContractStore.getState().pruneOrphans(ids),
  mkInput: (massPlan) => ({ manualDiscount: '', massPlan, customLoss: '' }),
};

const agency: StoreDesc<AgencyRowInputState> = {
  name: 'Агент (useAgencyStore)',
  getRows: () => useAgencyStore.getState().agencyRowInputs,
  setRows: (rows) => useAgencyStore.getState().setAgencyRowInputs(rows),
  getPast: () => useAgencyStore.getState().past,
  getFuture: () => useAgencyStore.getState().future,
  pushHistory: () => useAgencyStore.getState().pushHistory(),
  undo: () => useAgencyStore.getState().undo(),
  redo: () => useAgencyStore.getState().redo(),
  applyGlobalMass: (ids, mass) => useAgencyStore.getState().applyGlobalMass(ids, mass),
  pruneOrphans: (ids) => useAgencyStore.getState().pruneOrphans(ids),
  mkInput: (massPlan) => ({ paymentTerm: '', manualDiscount: '', massPlan, customLoss: '' }),
};

function testDealStore<TInput extends { massPlan: string }>(d: StoreDesc<TInput>): void {
  beforeEach(() => resetStores());

  it('pushHistory → undo → redo восстанавливает rowInputs дословно', () => {
    const A = { r1: d.mkInput('10') };
    const B = { r1: d.mkInput('20') };

    d.setRows(A);
    d.pushHistory();
    expect(d.getPast()).toEqual([A]);
    expect(d.getFuture()).toEqual([]);

    d.setRows(B);
    d.undo();
    expect(d.getRows()).toEqual(A);
    expect(d.getFuture()).toEqual([B]);
    expect(d.getPast()).toEqual([]);

    d.redo();
    expect(d.getRows()).toEqual(B);
    expect(d.getPast()).toEqual([A]);
    expect(d.getFuture()).toEqual([]);
  });

  it('undo/redo на пустой истории — no-op', () => {
    const A = { r1: d.mkInput('10') };
    d.setRows(A);
    d.undo();
    expect(d.getRows()).toEqual(A);
    d.redo();
    expect(d.getRows()).toEqual(A);
  });

  it('applyGlobalMass пишет massPlan видимым строкам и толкает историю', () => {
    d.setRows({ r1: d.mkInput(''), r2: d.mkInput('') });
    d.applyGlobalMass(['r1', 'r2'], '5');
    expect(d.getRows().r1.massPlan).toBe('5');
    expect(d.getRows().r2.massPlan).toBe('5');
    // История: прежние rowInputs ушли в past, future очищено.
    expect(d.getPast().length).toBe(1);
    expect(d.getFuture()).toEqual([]);
  });

  it('applyGlobalMass создаёт дефолтную строку для отсутствующего id', () => {
    d.setRows({});
    d.applyGlobalMass(['newId'], '7');
    expect(d.getRows().newId.massPlan).toBe('7');
  });

  it('история ограничена 50 (slice(-50))', () => {
    d.setRows({ r1: d.mkInput('0') });
    for (let i = 0; i < 60; i++) d.pushHistory();
    expect(d.getPast().length).toBe(50);
  });

  it('pruneOrphans убирает ключи вне validRowIds, оставляет валидные', () => {
    d.setRows({ keep: d.mkInput('1'), orphan: d.mkInput('2') });
    d.pruneOrphans(['keep']);
    expect(Object.keys(d.getRows())).toEqual(['keep']);
    expect(d.getRows().keep.massPlan).toBe('1');
  });

  it('pruneOrphans — no-op, если осиротевших нет (та же ссылка на объект строк)', () => {
    const rows = { a: d.mkInput('1'), b: d.mkInput('2') };
    d.setRows(rows);
    const before = d.getRows();
    d.pruneOrphans(['a', 'b']);
    // Нет удаляемых — фабрика возвращает пустой Partial, карта строк не пересоздаётся.
    expect(d.getRows()).toBe(before);
  });
}

describe(`createDealStore — каркас ${wholesale.name}`, () => testDealStore(wholesale));
describe(`createDealStore — каркас ${contract.name}`, () => testDealStore(contract));
describe(`createDealStore — каркас ${agency.name}`, () => testDealStore(agency));
