import { useWholesaleStore, useContractStore, useAgencyStore } from '../../src/shared';
import { seedApiStore, loadApiSnapshotFixture, type ApiSnapshotFixture } from './seedApiStore';

export const GOLD_585 = 'Золото 585';

/**
 * Реальные группы товара из пиновой фикстуры (api-snapshot-2026-07-13.json) с активным скорингом
 * ОДНОВРЕМЕННО для ДКП/Подряд/Агентский (проверено вручную по .state.scoring.parsed — см.
 * research.md). "Бриллианты" сознательно не взята: Прайс ДКП/Подряд/Агентский = 0 в этой фикстуре
 * (вырожденная строка, avgPrice=0 дал бы sumDeal=0 не из-за расчёта, а из-за данных).
 */
export const SCORING_GROUPS: ReadonlyArray<{ analytical: string; rarus: string; priceGroup: string }> = [
  { analytical: 'Массовка', rarus: '1-9 фианитов', priceGroup: 'массовка фианит' },
  { analytical: 'Цепи', rarus: 'Брасл.авт.вязки(биколор)', priceGroup: 'Цепи полновесные автомат' },
  { analytical: '2-я группа', rarus: 'Изд. с жемч или перлам 1', priceGroup: 'Жемчуг + перламутр крупные' },
  { analytical: 'Обручалка - бескаменка', rarus: 'Обр.кольца синтер.(биколор) ЛВ', priceGroup: 'Обручалка синтеринг' },
];

function ensureRowExists(fixture: ApiSnapshotFixture, analytical: string): void {
  const found = fixture.state.export.parsed.some(
    (r) => r['Металл'] === 'Золото' && r['Проба'] === '585' && r['АналитическаяГруппа'] === analytical,
  );
  if (!found) {
    throw new Error(
      `tests/helpers/scenarios.ts: строка с АналитическаяГруппа="${analytical}" не найдена в фикстуре — обновите SCORING_GROUPS`,
    );
  }
}

export interface ScenarioResult {
  /** id строк calculatorRows в порядке SCORING_GROUPS (формула `${metal}_${group}`, см. research.md D5). */
  rowIds: string[];
}

/** S1 (без акции, группировка Аналитическая) / S2 (акция вкл, группировка Прайсовая) — docs/test-scenarios.md. */
export function buildWholesaleScenario(opts: { promo?: boolean } = {}): ScenarioResult {
  const promo = opts.promo ?? false;
  const fixture = loadApiSnapshotFixture();
  seedApiStore(fixture);
  SCORING_GROUPS.forEach((g) => ensureRowExists(fixture, g.analytical));

  useWholesaleStore.getState().setIsPromoMode(promo);
  useWholesaleStore.getState().setGrouping(promo ? 'Прайсовая группа' : 'Аналитическая группа');
  useWholesaleStore.getState().setGlobalPaymentTerm('1.Предоплата');

  const rowIds = SCORING_GROUPS.map((g) => {
    const groupValue = promo ? g.priceGroup : g.analytical;
    const id = `${GOLD_585}_${groupValue}`;
    useWholesaleStore.getState().setRowInput(id, {
      paymentTerm: '1.Предоплата',
      manualDiscount: '',
      massPlan: '1',
      sumPlan: '',
    });
    return id;
  });

  return { rowIds };
}

/** S3 (Рарус, «Маржа с Ме» вкл) — docs/test-scenarios.md. */
export function buildContractScenario(): ScenarioResult {
  const fixture = loadApiSnapshotFixture();
  seedApiStore(fixture);
  SCORING_GROUPS.forEach((g) => ensureRowExists(fixture, g.analytical));

  useContractStore.getState().setMarginWithMetal(true);

  // Подряд: скоринговый тир матчится по СУММАРНОЙ массе всех активных строк (totalEvalMass,
  // ContractTab.tsx:368-400), не по деньгам. Массы подобраны, чтобы суммарно попасть в диапазон
  // 500-999 г -> тир Скидка=0.05 (5.0%), как в S3 docs/test-scenarios.md (500г на первую строку,
  // 1г на остальные — по образцу таблицы S3).
  const rowIds = SCORING_GROUPS.map((g, index) => {
    const id = `${GOLD_585}_${g.rarus}`;
    useContractStore.getState().setContractRowInput(id, {
      manualDiscount: '',
      massPlan: index === 0 ? '500' : '1',
      customLoss: '',
    });
    return id;
  });

  return { rowIds };
}

/** S4 (Рарус, ручная цена золота 7000 ₽) — docs/test-scenarios.md. */
export function buildAgencyScenario(): ScenarioResult {
  const fixture = loadApiSnapshotFixture();
  seedApiStore(fixture);
  SCORING_GROUPS.forEach((g) => ensureRowExists(fixture, g.analytical));

  useAgencyStore.getState().setGoldPrice('7000');
  useAgencyStore.getState().setGlobalPaymentTerm('1.Предоплата');

  const rowIds = SCORING_GROUPS.map((g) => {
    const id = `${GOLD_585}_${g.rarus}`;
    useAgencyStore.getState().setAgencyRowInput(id, {
      paymentTerm: '1.Предоплата',
      manualDiscount: '',
      massPlan: '50',
      customLoss: '',
    });
    return id;
  });

  return { rowIds };
}
