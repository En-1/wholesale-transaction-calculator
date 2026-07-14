import { describe, it, expect } from 'vitest';
import { computeWholesaleDeal, computeContractDeal, computeAgencyDeal } from '../../src/calc';
import type { CalculatorRowData } from '../../src/calc';
import type { ExportRow } from '../../src/shared';

// Прямые характеризационные тесты чистых compute*Deal (фича 008-calc-core, Фаза 2, шаг 5).
// Синтетические входы с ВЫЧИСЛИМЫМИ вручную полями. Полное покрытие на пиновой фикстуре —
// в golden-master (рендер вкладок теперь зовёт эти же функции).

const rawRow = (over: Partial<ExportRow> = {}): ExportRow => ({ 'Доля ДКП': '1', ...over });
const row = (over: Partial<CalculatorRowData> = {}): CalculatorRowData => ({
  id: 'r1', metal: 'Золото 585', groupName: 'Кольца', analyticalGroupName: 'Кольца',
  rawRows: [rawRow()], ...over,
});

describe('computeWholesaleDeal', () => {
  const base = {
    calculatorRows: [row({ rawRows: [rawRow({ 'Прайс ДКП': '5000' })] })],
    weightedAverages: { r1: { avgCC: 3000, avgPrice: 5000 } },
    terms: [{ 'Условия': 'T', 'НаценкаЦена': '0', 'НаценкаСС': '0' }],
    scoring: [],
    constData: { 'НДС Россия': '1.2' },
    globalPaymentTerm: 'T',
    totalShipment: '0',
    totalShipmentDiamonds: '0',
    isPromoMode: false,
  };

  it('активная строка: sumDeal/ccDeal/revenue/margin без скидки', () => {
    const r = computeWholesaleDeal({
      ...base,
      currentInputs: { r1: { paymentTerm: 'T', manualDiscount: '', massPlan: '10', sumPlan: '' } },
    }).r1;
    expect(r.isActive).toBe(true);
    expect(r.sumDeal).toBeCloseTo(50000, 4);
    expect(r.ccDeal).toBeCloseTo(30000, 4);
    expect(r.revenue).toBeCloseTo(41666.6667, 2);
    expect(r.margin).toBeCloseTo(11666.6667, 2);
    expect(r.finalDiscount).toBe(0);
  });

  it('ручная скидка 20% переопределяет скоринг', () => {
    const r = computeWholesaleDeal({
      ...base,
      currentInputs: { r1: { paymentTerm: 'T', manualDiscount: '20', massPlan: '10', sumPlan: '' } },
    }).r1;
    expect(r.finalDiscount).toBeCloseTo(0.2, 6);
    expect(r.sumDeal).toBeCloseTo(40000, 4); // 10*5000*0.8
  });

  it('неактивная строка (massPlan=0): isActive=false, sumDeal=0', () => {
    const r = computeWholesaleDeal({
      ...base,
      currentInputs: { r1: { paymentTerm: 'T', manualDiscount: '', massPlan: '0', sumPlan: '' } },
    }).r1;
    expect(r.isActive).toBe(false);
    expect(r.sumDeal).toBe(0);
  });
});

describe('computeContractDeal', () => {
  const r = computeContractDeal({
    calculatorRows: [row({ rawRows: [rawRow()] })],
    currentInputs: { r1: { massPlan: '10', manualDiscount: '', customLoss: '' } },
    weightedAverages: { r1: { avgWorkPrice: 2000, avgCC: 1500, avgLossLom: 0.1, avgLossChistota: 0.05 } },
    scoring: [],
    constData: { 'НДС Россия': '1.2', 'Золото (585)': '4000' },
    historyMass: '0',
    priceType: 'Чистота',
    marginWithMetal: false,
  }).r1;

  it('revenue = работа/НДС + металл; cost = avgCC*масса', () => {
    expect(r.isActive).toBe(true);
    expect(r.lossClient).toBeCloseTo(0.05, 6);              // priceType Чистота → avgLossChistota
    expect(r.revenue).toBeCloseTo(18666.6667, 2);           // 2000*10/1.2 + 10*0.05*4000
    expect(r.cost).toBeCloseTo(15000, 4);                   // 1500*10
    expect(r.margin).toBeCloseTo(3666.6667, 2);
  });
});

describe('computeAgencyDeal', () => {
  const input = {
    calculatorRows: [row({
      rawRows: [rawRow({
        'Прайс Агентский': '2000',
        'Потери Агентский Чистота': '5%',
        'Потери СС old': '0',
        'CC ДКП old': '1500',
      })],
    })],
    currentInputs: { r1: { paymentTerm: 'T', massPlan: '10', manualDiscount: '', customLoss: '' } },
    weightedAverages: { r1: { avgWorkPrice: 2000, avgCC: 1500, avgLossCC: 0, avgLossClient: 0.05 } },
    terms: [{ 'Условия': 'T', 'НаценкаЦена': '0' }],
    constData: { 'НДС Россия': '1.2', 'Золото (585)': '4000', 'Новый расчет': 'FALSE' },
    priceType: 'Чистота',
    goldPrice: '4000',
    activeGlobalTerm: 'T',
    scoring: [],
  };

  it('двойная итерация rawRows: metalPrice/sumDeal/revenue вычислимы', () => {
    const r = computeAgencyDeal(input).r1;
    expect(r.isActive).toBe(true);
    // metalPrice = (4000/999.9)*585
    expect(r.metalPrice).toBeCloseTo(2340.234, 2);
    // sum = (metalPrice/(1-0.05) + 2000)*10 ; revenue = sum/1.2
    expect(r.sumDeal).toBeCloseTo(44634.04, 1);
    expect(r.revenue).toBeCloseTo(37195.03, 1);
  });

  it('чистая функция: два вызова с тем же входом дают равный результат', () => {
    expect(computeAgencyDeal(input)).toEqual(computeAgencyDeal(input));
  });

  it('неактивная строка → isActive=false, sumDeal=0', () => {
    const r = computeAgencyDeal({
      ...input,
      currentInputs: { r1: { paymentTerm: 'T', massPlan: '0', manualDiscount: '', customLoss: '' } },
    }).r1;
    expect(r.isActive).toBe(false);
    expect(r.sumDeal).toBe(0);
  });
});
