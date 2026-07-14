import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AgencyTab } from '../../src/AgencyTab';
import {
  downloadAgencySpecificationPDF,
  downloadAgencySpecificationXLSX,
} from '../../src/documents';
import { buildAgencyScenario } from '../helpers/scenarios';
import { summarizeGrouped, type RowLike } from '../helpers/summarizeGrouped';
import { exportCalculatorSpecification } from '../helpers/exportFlows';

// Полный список экспортов, которые импортирует AgencyTab.tsx из './documents' (research.md D8) —
// у Agency нет Scoring-экспортов (нет модалки скоринга).
vi.mock('../../src/documents', () => ({
  downloadAgencySpecificationPDF: vi.fn(),
  downloadAgencySpecificationXLSX: vi.fn(),
  downloadAgencyPriceListPDF: vi.fn(),
  downloadAgencyPriceListXLSX: vi.fn(),
  downloadAgencyInternalApprovalXLSX: vi.fn(),
  downloadAgencyImportTemplateXLSX: vi.fn(),
}));

describe('AgencyTab: golden dealCalculations (docs/test-scenarios.md S4)', () => {
  it('S4 — группировка Рарус, ручная цена золота 7000 ₽, скидки скоринговые', async () => {
    buildAgencyScenario();
    render(<AgencyTab />);

    expect(screen.getByText('Финансовый результат')).toBeInTheDocument();
    expect(screen.getByText('Порядок расчетов')).toBeInTheDocument();

    await exportCalculatorSpecification(vi.mocked(downloadAgencySpecificationPDF), vi.mocked(downloadAgencySpecificationXLSX));

    const pdfCall = vi.mocked(downloadAgencySpecificationPDF).mock.calls[0];
    const xlsxCall = vi.mocked(downloadAgencySpecificationXLSX).mock.calls[0];

    // ИЗВЕСТНЫЙ БАГ safeloss-one-sided-clamp (architecture-review.md, AgencyTab.tsx:494,600):
    // safeLoss обрезает только loss>=1 (однобокий клэмп) — заморожено как есть, не чинится в Фазе 1.
    expect(summarizeGrouped(pdfCall[0] as unknown as Map<string, RowLike[]>)).toMatchSnapshot(
      'S4 groupedData (calc по строкам)',
    );
    expect({ clientName: pdfCall[1], clientInn: pdfCall[2] }).toMatchSnapshot('S4 client');
    expect(pdfCall[3]).toMatchSnapshot('S4 totalMetrics');

    expect(summarizeGrouped(xlsxCall[0] as unknown as Map<string, RowLike[]>)).toEqual(
      summarizeGrouped(pdfCall[0] as unknown as Map<string, RowLike[]>),
    );
  });
});
