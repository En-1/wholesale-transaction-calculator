import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ContractTab } from '../../src/ContractTab';
import {
  downloadContractSpecificationPDF,
  downloadContractSpecificationXLSX,
} from '../../src/documents';
import { buildContractScenario } from '../helpers/scenarios';
import { summarizeGrouped, type RowLike } from '../helpers/summarizeGrouped';
import { exportCalculatorSpecification } from '../helpers/exportFlows';

// Полный список экспортов, которые импортирует ContractTab.tsx из './documents' (research.md D8).
vi.mock('../../src/documents', () => ({
  downloadContractSpecificationPDF: vi.fn(),
  downloadContractSpecificationXLSX: vi.fn(),
  downloadContractScoringPDF: vi.fn(),
  downloadContractScoringXLSX: vi.fn(),
  downloadContractPriceListPDF: vi.fn(),
  downloadContractPriceListXLSX: vi.fn(),
  downloadContractInternalApprovalXLSX: vi.fn(),
  downloadContractImportTemplateXLSX: vi.fn(),
}));

describe('ContractTab: golden dealCalculations (docs/test-scenarios.md S3)', () => {
  it('S3 — группировка Рарус, «Маржа с Ме» вкл, скидки скоринговые', async () => {
    buildContractScenario();
    render(<ContractTab />);

    expect(screen.getByText('Финансовый результат')).toBeInTheDocument();
    expect(screen.getByText('Порядок расчетов')).toBeInTheDocument();

    await exportCalculatorSpecification(vi.mocked(downloadContractSpecificationPDF), vi.mocked(downloadContractSpecificationXLSX));

    const pdfCall = vi.mocked(downloadContractSpecificationPDF).mock.calls[0];
    const xlsxCall = vi.mocked(downloadContractSpecificationXLSX).mock.calls[0];

    // ИЗВЕСТНОЕ РАСХОЖДЕНИЕ contract-virtual-nds-divergence (architecture-review.md, ContractTab.tsx:543):
    // totalMetrics пересчитывает virtual-выручку с сырым НДС (гард >0 обнуляет работу), расходясь с
    // построчным ||1.2. Снапшот ниже фиксирует ТЕКУЩИЙ результат как есть — не чинится в Фазе 1.
    expect(summarizeGrouped(pdfCall[0] as unknown as Map<string, RowLike[]>)).toMatchSnapshot(
      'S3 groupedData (calc по строкам)',
    );
    expect({ clientName: pdfCall[1], clientInn: pdfCall[2] }).toMatchSnapshot('S3 client');
    expect(pdfCall[3]).toMatchSnapshot('S3 totalMetrics');

    expect(summarizeGrouped(xlsxCall[0] as unknown as Map<string, RowLike[]>)).toEqual(
      summarizeGrouped(pdfCall[0] as unknown as Map<string, RowLike[]>),
    );
  });
});
