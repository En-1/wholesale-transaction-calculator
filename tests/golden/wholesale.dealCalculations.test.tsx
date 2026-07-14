import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WholesaleTab } from '../../src/WholesaleTab';
import {
  downloadSpecificationPDF,
  downloadSpecificationXLSX,
} from '../../src/documents';
import { buildWholesaleScenario } from '../helpers/scenarios';
import { summarizeGrouped, type RowLike } from '../helpers/summarizeGrouped';
import { exportCalculatorSpecification } from '../helpers/exportFlows';

// Полный список экспортов, которые импортирует WholesaleTab.tsx из './documents' (research.md D8) —
// частичный мок ломает немоканые импорты (стали бы undefined).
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

describe('WholesaleTab: golden dealCalculations (docs/test-scenarios.md S1/S2)', () => {
  it('S1 — группировка Аналитическая, без акции, скидки скоринговые', async () => {
    buildWholesaleScenario({ promo: false });
    render(<WholesaleTab />);

    expect(screen.getByText('Финансовый результат')).toBeInTheDocument();
    expect(screen.getByText('Порядок расчетов')).toBeInTheDocument();

    await exportCalculatorSpecification(vi.mocked(downloadSpecificationPDF), vi.mocked(downloadSpecificationXLSX));

    const pdfCall = vi.mocked(downloadSpecificationPDF).mock.calls[0];
    const xlsxCall = vi.mocked(downloadSpecificationXLSX).mock.calls[0];

    expect(summarizeGrouped(pdfCall[0] as unknown as Map<string, RowLike[]>)).toMatchSnapshot(
      'S1 groupedData (calc по строкам)',
    );
    expect({ clientName: pdfCall[1], clientInn: pdfCall[2] }).toMatchSnapshot('S1 client');
    expect(pdfCall[3]).toMatchSnapshot('S1 totalMetrics');

    // PDF и XLSX должны получать одинаковые входные данные (документ==экран на границе payload).
    expect(summarizeGrouped(xlsxCall[0] as unknown as Map<string, RowLike[]>)).toEqual(
      summarizeGrouped(pdfCall[0] as unknown as Map<string, RowLike[]>),
    );
  });

  it('S2 — группировка Прайсовая, акция вкл (характеризует ветку isPromoApplied)', async () => {
    buildWholesaleScenario({ promo: true });
    render(<WholesaleTab />);

    await exportCalculatorSpecification(vi.mocked(downloadSpecificationPDF), vi.mocked(downloadSpecificationXLSX));

    const pdfCall = vi.mocked(downloadSpecificationPDF).mock.calls[0];

    expect(summarizeGrouped(pdfCall[0] as unknown as Map<string, RowLike[]>)).toMatchSnapshot(
      'S2 groupedData (акция вкл)',
    );
    expect(pdfCall[3]).toMatchSnapshot('S2 totalMetrics (акция вкл)');
  });
});
