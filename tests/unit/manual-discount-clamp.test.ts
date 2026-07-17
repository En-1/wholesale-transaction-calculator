import { describe, it, expect } from 'vitest';
import { computeWholesaleDeal, computeContractDeal, computeAgencyDeal } from '../../src/calc';
import type { CalculatorRowData } from '../../src/calc';
import type { ExportRow } from '../../src/shared';

// REQ-3.2 (Фаза 3, фича 009): ручной ввод скидки в построчном расчёте compute*Deal ограничен СВЕРХУ
// (Math.min(x,1)); нижней границы НЕТ — отрицательная скидка (наценка) сохраняется на всех вкладках
// (решение владельца №1). Закрывает manual-discount-unclamped (ввод «150» давал скидку 1.5 -> отриц. сумму).

const rawRow = (over: Partial<ExportRow> = {}): ExportRow => ({ 'Доля ДКП': '1', ...over });
const row = (over: Partial<CalculatorRowData> = {}): CalculatorRowData => ({
  id: 'r1', metal: 'Золото 585', groupName: 'Кольца', analyticalGroupName: 'Кольца',
  rawRows: [rawRow()], ...over,
});

const wholesale = (manualDiscount: string) => computeWholesaleDeal({
  calculatorRows: [row({ rawRows: [rawRow({ 'Прайс ДКП': '5000' })] })],
  weightedAverages: { r1: { avgCC: 3000, avgPrice: 5000 } },
  terms: [{ 'Условия': 'T', 'НаценкаЦена': '0', 'НаценкаСС': '0' }],
  scoring: [],
  constData: { 'НДС Россия': '1.2' },
  globalPaymentTerm: 'T',
  totalShipment: '0',
  totalShipmentDiamonds: '0',
  isPromoMode: false,
  currentInputs: { r1: { paymentTerm: 'T', manualDiscount, massPlan: '10', sumPlan: '' } },
}).r1;

const contract = (manualDiscount: string) => computeContractDeal({
  calculatorRows: [row({ rawRows: [rawRow()] })],
  currentInputs: { r1: { massPlan: '10', manualDiscount, customLoss: '' } },
  weightedAverages: { r1: { avgWorkPrice: 2000, avgCC: 1500, avgLossLom: 0.1, avgLossChistota: 0.05 } },
  scoring: [],
  constData: { 'НДС Россия': '1.2', 'Золото (585)': '4000' },
  historyMass: '0',
  priceType: 'Чистота',
  marginWithMetal: false,
}).r1;

const agency = (manualDiscount: string) => computeAgencyDeal({
  calculatorRows: [row({
    rawRows: [rawRow({
      'Прайс Агентский': '2000', 'Потери Агентский Чистота': '5%', 'Потери СС old': '0', 'CC ДКП old': '1500',
    })],
  })],
  currentInputs: { r1: { paymentTerm: 'T', massPlan: '10', manualDiscount, customLoss: '' } },
  weightedAverages: { r1: { avgWorkPrice: 2000, avgCC: 1500, avgLossCC: 0, avgLossClient: 0.05 } },
  terms: [{ 'Условия': 'T', 'НаценкаЦена': '0' }],
  constData: { 'НДС Россия': '1.2', 'Золото (585)': '4000', 'Новый расчет': 'FALSE' },
  priceType: 'Чистота',
  goldPrice: '4000',
  activeGlobalTerm: 'T',
  scoring: [],
}).r1;

describe('REQ-3.2: верхний клэмп ручной скидки «150» -> 1 (все три вкладки)', () => {
  it('Опт: manualDiscount=150 -> finalDiscount=1, sumDeal не отрицателен', () => {
    const r = wholesale('150');
    expect(r.finalDiscount).toBe(1);
    expect(r.sumDeal).toBeGreaterThanOrEqual(0); // 10*5000*(1-1)*(1+0) = 0, не отрицательно
  });
  it('Подряд: manualDiscount=150 -> finalDiscount=1', () => {
    expect(contract('150').finalDiscount).toBe(1);
  });
  it('Агент: manualDiscount=150 -> finalDiscount=1', () => {
    expect(agency('150').finalDiscount).toBe(1);
  });
});

describe('REQ-3.2: отрицательная ручная скидка (наценка) СОХРАНЯЕТСЯ (нижней границы нет, решение №1)', () => {
  it('Опт: manualDiscount=-15 -> finalDiscount=-0.15', () => {
    expect(wholesale('-15').finalDiscount).toBeCloseTo(-0.15, 6);
  });
  it('Подряд: manualDiscount=-15 -> finalDiscount=-0.15', () => {
    expect(contract('-15').finalDiscount).toBeCloseTo(-0.15, 6);
  });
  it('Агент: manualDiscount=-15 -> finalDiscount=-0.15', () => {
    expect(agency('-15').finalDiscount).toBeCloseTo(-0.15, 6);
  });
});

describe('REQ-3.2: нормальная ручная скидка (<=100%) не меняется', () => {
  it('Опт: manualDiscount=20 -> finalDiscount=0.2', () => {
    expect(wholesale('20').finalDiscount).toBeCloseTo(0.2, 6);
  });
});
