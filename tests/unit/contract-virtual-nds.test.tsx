import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { ContractTab } from '../../src/ContractTab';
import { useApiStore } from '../../src/shared';
import { buildContractScenario } from '../helpers/scenarios';
import { downloadContractInternalApprovalXLSX } from '../../src/documents';

// REQ-3.4 (Фаза 3, фича 009): virtual-выручка сводки Подряда (ContractTab.totalMetrics) считается тем же
// getNds-фолбэком (||1.2), что и построчный путь computeContractDeal. Было: сырой
// parseNum(constData['НДС Россия']) под гардом >0 -> при пустом НДС work-компонента virtual зануляется,
// расходясь с построчной. Закрыт contract-virtual-nds-divergence.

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

function setNds(value: string): void {
  const c = { ...useApiStore.getState().const };
  c.parsed = { ...c.parsed, 'НДС Россия': value };
  useApiStore.setState({ const: c });
}

async function exportAndGetVirtualProfitability(callIndex: number): Promise<number> {
  fireEvent.click(screen.getByText('Экспорт'));
  fireEvent.click(await screen.findByText('Внутреннее согласование (XLSX)'));
  await waitFor(() =>
    expect(vi.mocked(downloadContractInternalApprovalXLSX).mock.calls.length).toBeGreaterThan(callIndex),
  );
  const payload = vi.mocked(downloadContractInternalApprovalXLSX).mock.calls[callIndex][0] as {
    metrics: { virtualProfitability: number };
  };
  return payload.metrics.virtualProfitability;
}

describe('REQ-3.4: virtual-НДС сводки Подряда через getNds (contract-virtual-nds-divergence)', () => {
  it('пустой НДС -> virtual-маржинальность == случаю НДС=1.2 (фолбэк), а не зануляется сырым делителем', async () => {
    buildContractScenario();

    // Эталон: явный валидный НДС = 1.2.
    setNds('1.2');
    render(<ContractTab />);
    const virtualValid = await exportAndGetVirtualProfitability(0);
    cleanup();

    // Пустой НДС: getNds -> фолбэк 1.2, virtual считается так же (не 0 из-за гарда >0).
    setNds('');
    render(<ContractTab />);
    const virtualEmpty = await exportAndGetVirtualProfitability(1);

    expect(virtualValid).not.toBe(0);
    expect(virtualEmpty).toBeCloseTo(virtualValid, 10);
  });
});
