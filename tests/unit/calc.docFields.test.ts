import { describe, it, expect } from 'vitest';
import { computeWholesaleDeal, computeContractDeal, computeAgencyDeal } from '../../src/calc';
import type { CalculatorRowData } from '../../src/calc';
import type { ExportRow } from '../../src/shared';

// Фаза 4 (фича 010): характеризация новых полей *CalcResult для документов
// (baseSum / basePriceDisplay / pricePerGram; Подряд + virtualRevenue / virtualRowMargin).
// Значения совпадают с ручным расчётом и с тем, что документы РАНЬШЕ реконструировали сами.

const rawRow = (over: Partial<ExportRow> = {}): ExportRow => ({ 'Доля ДКП': '1', ...over });
const row = (over: Partial<CalculatorRowData> = {}): CalculatorRowData => ({
  id: 'r1', metal: 'Золото 585', groupName: 'Кольца', analyticalGroupName: 'Кольца',
  rawRows: [rawRow()], ...over,
});

describe('Опт — поля документа (CalcResult)', () => {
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

  it('без скидки: baseSum == sumDeal; basePriceDisplay == сырой avgPrice; pricePerGram == sumDeal/massDeal', () => {
    const r = computeWholesaleDeal({
      ...base,
      currentInputs: { r1: { paymentTerm: 'T', manualDiscount: '', massPlan: '10', sumPlan: '' } },
    }).r1;
    expect(r.baseSum).toBeCloseTo(50000, 4);          // 10*5000*(1+0)
    expect(r.basePriceDisplay).toBeCloseTo(5000, 6);  // сырой avgPrice, БЕЗ наценки
    expect(r.pricePerGram).toBeCloseTo(5000, 6);      // 50000/10
  });

  it('со скидкой 20%: baseSum ДО скидки (=sumDeal/(1-disc)); pricePerGram по sumDeal', () => {
    const r = computeWholesaleDeal({
      ...base,
      currentInputs: { r1: { paymentTerm: 'T', manualDiscount: '20', massPlan: '10', sumPlan: '' } },
    }).r1;
    expect(r.sumDeal).toBeCloseTo(40000, 4);
    expect(r.baseSum).toBeCloseTo(50000, 4);          // без скидки — устойчиво и при disc>1
    expect(r.pricePerGram).toBeCloseTo(4000, 6);      // 40000/10
  });

  it('наценка 10% в базовой сумме, но НЕ в basePriceDisplay', () => {
    const r = computeWholesaleDeal({
      ...base,
      terms: [{ 'Условия': 'T', 'НаценкаЦена': '10%', 'НаценкаСС': '0' }],
      currentInputs: { r1: { paymentTerm: 'T', manualDiscount: '', massPlan: '10', sumPlan: '' } },
    }).r1;
    expect(r.baseSum).toBeCloseTo(55000, 4);          // 10*5000*(1+0.1)
    expect(r.basePriceDisplay).toBeCloseTo(5000, 6);  // сырой avgPrice, наценка НЕ входит (решение №2)
  });

  it('неактивная строка: baseSum/pricePerGram = 0', () => {
    const r = computeWholesaleDeal({
      ...base,
      currentInputs: { r1: { paymentTerm: 'T', manualDiscount: '', massPlan: '0', sumPlan: '' } },
    }).r1;
    expect(r.baseSum).toBe(0);
    expect(r.pricePerGram).toBe(0);
  });
});

describe('Подряд — поля документа + закрытие долга virtual', () => {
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

  it('baseSum = avgWorkPrice*massDeal; basePriceDisplay = avgWorkPrice; pricePerGram = sumDeal/massDeal', () => {
    expect(r.baseSum).toBeCloseTo(20000, 4);          // 2000*10
    expect(r.basePriceDisplay).toBeCloseTo(2000, 6);
    expect(r.pricePerGram).toBeCloseTo(2000, 6);      // 20000/10 (скидки нет)
  });

  it('virtualRevenue/virtualRowMargin присутствуют и согласованы (нет скидки → == revenue/margin)', () => {
    expect(r.virtualRevenue).toBeCloseTo(18666.6667, 2);      // 2000*10/1.2 + 10*0.05*4000
    expect(r.virtualRowMargin).toBeCloseTo(3666.6667, 2);     // virtualRevenue - cost(15000)
    expect(r.virtualRevenue).toBeCloseTo(r.revenue, 6);       // без скидки virtual == факт
    expect(r.virtualRowMargin).toBeCloseTo(r.margin, 6);
  });
});

describe('Агент — поля документа (работа за грамм)', () => {
  const r = computeAgencyDeal({
    calculatorRows: [row({
      rawRows: [rawRow({
        'Прайс Агентский': '2000', 'Потери Агентский Чистота': '5%',
        'Потери СС old': '0', 'CC ДКП old': '1500',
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
  }).r1;

  it('baseSum = avgWorkPrice*massDeal; basePriceDisplay = avgWorkPrice; pricePerGram = workSum/massDeal', () => {
    expect(r.baseSum).toBeCloseTo(20000, 4);          // 2000*10
    expect(r.basePriceDisplay).toBeCloseTo(2000, 6);
    expect(r.pricePerGram).toBeCloseTo(r.workSum / r.massDeal, 6); // работа за грамм
    expect(r.pricePerGram).toBeCloseTo(2000, 4);      // workSum=2000*10 → 2000
  });
});
