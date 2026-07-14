import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WholesaleTab } from '../../src/WholesaleTab';
import { downloadSpecificationPDF } from '../../src/documents';
import { useWholesaleStore } from '../../src/shared';
import { buildWholesaleScenario, GOLD_585, SCORING_GROUPS } from '../helpers/scenarios';

// Полный список экспортов, которые импортирует WholesaleTab.tsx из './documents' (research.md D8).
vi.mock('../../src/documents', () => ({
  downloadSpecificationPDF: vi.fn(),
  downloadSpecificationXLSX: vi.fn(),
  downloadScoringPDF: vi.fn(),
  downloadScoringXLSX: vi.fn(),
  downloadPriceListPDF: vi.fn(),
  downloadPriceListXLSX: vi.fn(),
  downloadInternalApprovalXLSX: vi.fn(),
  downloadImportTemplateXLSX: vi.fn(),
}));

// Строка "Массовка" — та же, что использует buildWholesaleScenario() (первая в SCORING_GROUPS);
// id выводится из тех же констант, чтобы не разъезжаться с формулой в scenarios.ts.
const MASSOVKA_ROW_ID = `${GOLD_585}_${SCORING_GROUPS[0].analytical}`;

async function exportAndGetRowCalc(rowId: string) {
  fireEvent.click(screen.getByText('Экспорт'));
  fireEvent.click(await screen.findByText('PDF Спецификация'));
  await waitFor(() => expect(downloadSpecificationPDF).toHaveBeenCalled());

  const [groupedData] = vi.mocked(downloadSpecificationPDF).mock.calls[0];
  const rows = Array.from((groupedData as Map<string, Array<{ id: string; calc: unknown }>>).values()).flat();
  const row = rows.find((r) => r.id === rowId);
  if (!row) throw new Error(`edge-cases.test.tsx: строка ${rowId} не найдена среди экспортированных`);
  return row.calc;
}

describe('Golden: края расчёта — нулевая/отрицательная маржа (docs/phase-1-task-spec.md, приоритет (4))', () => {
  it('нулевая валовая маржа (manualDiscount подобран так, что margin ≈ 0) — фиксируется как есть, без деления на ноль', async () => {
    buildWholesaleScenario();
    // 20.092266% — подобрано аналитически под avgCC/avgPrice/НДС строки "Массовка" в этой пиновой
    // фикстуре (1 - avgCC*nds/avgPrice), см. research.md. Специфично для данных фикстуры.
    useWholesaleStore.getState().setRowInput(MASSOVKA_ROW_ID, {
      paymentTerm: '1.Предоплата',
      manualDiscount: '20.092266',
      massPlan: '1',
      sumPlan: '',
    });
    render(<WholesaleTab />);

    const calc = await exportAndGetRowCalc(MASSOVKA_ROW_ID);
    expect((calc as { margin: number }).margin).toBeCloseTo(0, 1);
    expect(calc).toMatchSnapshot('Массовка — margin ≈ 0');
  });

  it('отрицательная скидка (наценка) — решение №1: допустима на всех вкладках, не клэмпится к 0', async () => {
    buildWholesaleScenario();
    useWholesaleStore.getState().setRowInput(MASSOVKA_ROW_ID, {
      paymentTerm: '1.Предоплата',
      manualDiscount: '-15',
      massPlan: '1',
      sumPlan: '',
    });
    render(<WholesaleTab />);

    const calc = await exportAndGetRowCalc(MASSOVKA_ROW_ID);
    expect((calc as { finalDiscount: number }).finalDiscount).toBeCloseTo(-0.15);
    expect(calc).toMatchSnapshot('Массовка — отрицательная скидка -15% (наценка)');
  });

  it('отрицательная валовая маржа (скидка 90% — продажа ниже себестоимости)', async () => {
    buildWholesaleScenario();
    useWholesaleStore.getState().setRowInput(MASSOVKA_ROW_ID, {
      paymentTerm: '1.Предоплата',
      manualDiscount: '90',
      massPlan: '1',
      sumPlan: '',
    });
    render(<WholesaleTab />);

    const calc = await exportAndGetRowCalc(MASSOVKA_ROW_ID);
    expect((calc as { margin: number }).margin).toBeLessThan(0);
    expect(calc).toMatchSnapshot('Массовка — margin < 0 (скидка 90%)');
  });
});

// ИЗВЕСТНЫЙ БАГ totalmetrics-nan-posture-divergence (architecture-review.md, AgencyTab.tsx:682-691
// vs WholesaleTab.tsx:701): Agency страхует агрегаты totalMetrics через `|| 0` построчно, Опт/Подряд —
// нет, поэтому один NaN в любой активной строке отравил бы весь итог totalMetrics на этих двух
// вкладках. НЕ характеризуется исполнением здесь: строчный `nds` в самом Wholesale-useMemo уже
// защищён фолбэком `|| 1.2` (WholesaleTab.tsx:559) — та же инъекция пустого 'НДС Россия', что даёт
// NaN в Agency (см. reverse-margin.test.tsx, agency-nds-no-fallback), в Wholesale НЕ проходит, а иной
// реалистичный путь к NaN в totalMetrics в рамках этой фичи не сконструирован. Зафиксировано как факт
// асимметрии защиты между вкладками — Фаза 3 обязана унифицировать политику NaN и обновить это примечание.
