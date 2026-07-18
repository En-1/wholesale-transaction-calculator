import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  useWholesaleStore,
  useAppStore,
  type RowInputState,
} from '../../src/shared';
import { resetStores } from '../helpers/resetStores';

/**
 * Фаза 5, REQ-5.2 (US1): persist migrate + partialize.
 * - past/future НЕ персистятся (история не переживает перезагрузку);
 * - migrate частичный: несовместимая версия сохраняет активную сделку (карту строк), фильтры/флаги
 *   сбрасываются к дефолтам; совместимая версия — как есть, но история пустая;
 * - appStore: isTechAuth вне persist (session-only), activeTab='tech' не сохраняется (сброс на Опт).
 * (persist-no-migrate-deal-stores, stale-rowinputs-on-grouping-change, tech-auth-persisted-two-paths)
 */

interface PersistEnvelope {
  state: Record<string, unknown>;
  version: number;
}

const DEAL_KEY = 'wholesale-deal-cache';
const APP_KEY = 'app-cache';

function readEnvelope(key: string): PersistEnvelope {
  return JSON.parse(localStorage.getItem(key) ?? '{}') as PersistEnvelope;
}

function mkInput(massPlan: string): RowInputState {
  return { paymentTerm: '', manualDiscount: '', massPlan, sumPlan: '' };
}

describe('Фаза 5 REQ-5.2 — partialize (не персистить past/future)', () => {
  beforeEach(() => resetStores());
  afterEach(() => localStorage.clear());

  it('сериализованный deal-persist НЕ содержит past/future, но содержит активную сделку', () => {
    useWholesaleStore.setState({
      rowInputs: { r1: mkInput('5') },
      past: [{ r1: mkInput('0') }],
      future: [{ r1: mkInput('1') }],
    });

    const env = readEnvelope(DEAL_KEY);
    expect(env.state.past).toBeUndefined();
    expect(env.state.future).toBeUndefined();
    expect(env.state.rowInputs).toEqual({ r1: mkInput('5') });
  });
});

describe('Фаза 5 REQ-5.2 — migrate (частичный)', () => {
  beforeEach(() => resetStores());
  afterEach(() => localStorage.clear());

  it('несовместимая версия: активная сделка сохранена, фильтры/флаги сброшены, история пуста', async () => {
    localStorage.setItem(
      DEAL_KEY,
      JSON.stringify({
        version: 1, // стор на version:2 → mismatch
        state: {
          rowInputs: { r1: mkInput('5') },
          globalPaymentTerm: 'СТАРОЕ УСЛОВИЕ',
          selectedMetals: ['Серебро 925'],
          past: [{ x: mkInput('9') }],
          future: [{ y: mkInput('8') }],
        },
      }),
    );

    await useWholesaleStore.persist.rehydrate();
    const s = useWholesaleStore.getState();

    // Активная сделка сохранена (совместимая форма Record<string,object>).
    expect(s.rowInputs).toEqual({ r1: mkInput('5') });
    // История всегда пуста после гидрации.
    expect(s.past).toEqual([]);
    expect(s.future).toEqual([]);
    // Несовместимое (фильтры/флаги) сброшено к дефолтам через merge с initial.
    expect(s.globalPaymentTerm).toBe('');
    expect(s.selectedMetals).toEqual(['Золото 585']);
  });

  it('совместимая версия: состояние сохранено как есть, история пуста', async () => {
    localStorage.setItem(
      DEAL_KEY,
      JSON.stringify({
        version: 2, // совпадает со стором
        state: {
          rowInputs: { r1: mkInput('7') },
          globalPaymentTerm: 'СОХРАНИТЬ',
          past: [{ x: mkInput('9') }],
          future: [],
        },
      }),
    );

    await useWholesaleStore.persist.rehydrate();
    const s = useWholesaleStore.getState();

    expect(s.rowInputs).toEqual({ r1: mkInput('7') });
    expect(s.globalPaymentTerm).toBe('СОХРАНИТЬ');
    expect(s.past).toEqual([]);
    expect(s.future).toEqual([]);
  });

  it('битая карта строк (не объект) при mismatch → пустая сделка, без падения', async () => {
    localStorage.setItem(
      DEAL_KEY,
      JSON.stringify({ version: 1, state: { rowInputs: 'мусор', past: [], future: [] } }),
    );

    await useWholesaleStore.persist.rehydrate();
    const s = useWholesaleStore.getState();

    expect(s.rowInputs).toEqual({});
    expect(s.past).toEqual([]);
  });
});

describe('Фаза 5 REQ-5.6 — appStore partialize (isTechAuth session-only)', () => {
  beforeEach(() => resetStores());
  afterEach(() => localStorage.clear());

  it('isTechAuth НЕ персистится; activeTab=tech сохраняется как wholesale; профиль сохранён', () => {
    useAppStore.setState({
      isTechAuth: true,
      activeTab: 'tech',
      clientName: 'ООО Ромашка',
      clientInn: '7701234567',
    });

    const env = readEnvelope(APP_KEY);
    expect(env.state.isTechAuth).toBeUndefined();
    expect(env.state.activeTab).toBe('wholesale');
    expect(env.state.clientName).toBe('ООО Ромашка');
    expect(env.state.clientInn).toBe('7701234567');
  });

  it('после гидрации persist без isTechAuth доступ закрыт (false)', async () => {
    localStorage.setItem(
      APP_KEY,
      JSON.stringify({ version: 1, state: { activeTab: 'wholesale', clientName: '', clientInn: '' } }),
    );

    await useAppStore.persist.rehydrate();
    expect(useAppStore.getState().isTechAuth).toBe(false);
  });
});
