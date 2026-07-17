import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WholesaleTab } from '../../src/WholesaleTab';
import { ContractTab } from '../../src/ContractTab';
import { AgencyTab } from '../../src/AgencyTab';
import {
  downloadPriceListPDF,
  downloadPriceListXLSX,
  downloadInternalApprovalXLSX,
  downloadContractPriceListPDF,
  downloadContractPriceListXLSX,
  downloadContractInternalApprovalXLSX,
  downloadAgencyPriceListPDF,
  downloadAgencyPriceListXLSX,
  downloadAgencyInternalApprovalXLSX,
} from '../../src/documents';
import { buildWholesaleScenario, buildContractScenario, buildAgencyScenario, SCORING_GROUPS } from '../helpers/scenarios';

const SCENARIO_ANALYTICAL_GROUPS = new Set(SCORING_GROUPS.map((g) => g.analytical));

interface PriceListRowLike {
  analyticalGroup?: string;
}

const SNAPSHOT_SAMPLE_LIMIT = 5;

// priceListTable — ПОЛНЫЙ прайс-каталог (десятки-сотни строк, не только сценарий). Снапшот сужается
// до первых SNAPSHOT_SAMPLE_LIMIT строк из SCORING_GROUPS + totalRowCount/matchedRowCount (доказывает,
// что каталог не обрезан молча вычислением, а сужен только на уровне представления снапшота).
function summarizePriceListArgs(args: unknown[]): unknown[] {
  const [data, ...rest] = args as [PriceListRowLike[], ...unknown[]];
  const matched = data.filter((row) => row.analyticalGroup && SCENARIO_ANALYTICAL_GROUPS.has(row.analyticalGroup));
  return [
    { totalRowCount: data.length, matchedRowCount: matched.length, sample: matched.slice(0, SNAPSHOT_SAMPLE_LIMIT) },
    ...rest,
  ];
}

interface RowWithRawRows {
  rawRows?: unknown;
}

// activeRows для InternalApproval несёт rawRows (сырые строки фикстуры, уже зафиксированные самой
// фикстурой) внутри каждой строки — опускаем для читаемого diff'а, как и в golden dealCalculations.
// Фаза 4 (фича 010): payload типизирован конкретными *TableRowData[] (any снят на границе) — хелпер
// обобщён по типу строки/пейлоада, снапшот (runtime-значения) не меняется.
function stripRawRows<T extends RowWithRawRows>(rows: T[]): Array<Omit<T, 'rawRows'>> {
  return rows.map(({ rawRows, ...rest }) => rest);
}

function summarizeInternalApproval<P extends { rows: RowWithRawRows[] }>(payload: P) {
  return { ...payload, rows: stripRawRows(payload.rows) };
}

// Полные списки экспортов по вкладке (research.md D8) — частичный мок ломает немоканые импорты.
vi.mock('../../src/documents', () => ({
  downloadSpecificationPDF: vi.fn(),
  downloadSpecificationXLSX: vi.fn(),
  downloadScoringPDF: vi.fn(),
  downloadScoringXLSX: vi.fn(),
  downloadPriceListPDF: vi.fn(),
  downloadPriceListXLSX: vi.fn(),
  downloadInternalApprovalXLSX: vi.fn(),
  downloadImportTemplateXLSX: vi.fn(),
  downloadContractSpecificationPDF: vi.fn(),
  downloadContractSpecificationXLSX: vi.fn(),
  downloadContractScoringPDF: vi.fn(),
  downloadContractScoringXLSX: vi.fn(),
  downloadContractPriceListPDF: vi.fn(),
  downloadContractPriceListXLSX: vi.fn(),
  downloadContractInternalApprovalXLSX: vi.fn(),
  downloadContractImportTemplateXLSX: vi.fn(),
  downloadAgencySpecificationPDF: vi.fn(),
  downloadAgencySpecificationXLSX: vi.fn(),
  downloadAgencyPriceListPDF: vi.fn(),
  downloadAgencyPriceListXLSX: vi.fn(),
  downloadAgencyInternalApprovalXLSX: vi.fn(),
  downloadAgencyImportTemplateXLSX: vi.fn(),
}));

async function openPriceListModal() {
  fireEvent.click(screen.getByText('Прайс'));
  fireEvent.click(await screen.findByText('Прайс-лист'));
}

async function openExportModal() {
  fireEvent.click(screen.getByText('Экспорт'));
  await screen.findByText('Внутреннее согласование (XLSX)');
}

describe('«Документ == экран»: payload, передаваемый в documents.tsx (docs/phase-1-task-spec.md REQ-1.6)', () => {
  describe('Wholesale', () => {
    it('PriceList — PDF и XLSX получают идентичные входные данные (граница подтверждена, внутренний пересчёт — нет)', async () => {
      buildWholesaleScenario();
      render(<WholesaleTab />);
      await openPriceListModal();

      fireEvent.click(await screen.findByText('PDF'));
      await waitFor(() => expect(downloadPriceListPDF).toHaveBeenCalled());
      fireEvent.click(screen.getByText('XLSX'));
      await waitFor(() => expect(downloadPriceListXLSX).toHaveBeenCalled());

      const pdfArgs = vi.mocked(downloadPriceListPDF).mock.calls[0];
      const xlsxArgs = vi.mocked(downloadPriceListXLSX).mock.calls[0];

      // ИЗВЕСТНЫЙ БАГ pricelist-base-price-pdf-vs-screen-xlsx (architecture-review.md,
      // documents.tsx:254 vs 810): PDF домножает avgPrice на (1+markupPrice) ВНУТРИ documents.tsx —
      // это происходит ПОСЛЕ этой границы и НЕ воспроизводится этим тестом (documents.tsx замокан
      // целиком, react-pdf не рендерится). Проверка ниже подтверждает: на входе (здесь) аргументы
      // PDF и XLSX идентичны — расхождение полностью внутреннее. Фаза 4 обязана свести оба пути и
      // обновить это примечание. По той же причине (внутренний пересчёт после мокнутой границы,
      // не воспроизводится этим тестом) здесь же фиксируются: rounding-only-in-pdf,
      // discount-representation-pdf-vs-xlsx, doc-recomputes-base-sum-work и doc-basesum-negative
      // (documents.tsx:114,649 — baseSumTotal=sumDeal/(1-finalDiscount) защищён только от ==0; при
      // finalDiscount>1 даёт мусор в документе — см. edge-cases.test.tsx для сценария с discount>1
      // на экране, где сам расчёт уже характеризован).
      expect(pdfArgs).toEqual(xlsxArgs);
      expect(summarizePriceListArgs(pdfArgs)).toMatchSnapshot('Wholesale PriceList args (data, paymentTerm, evalSum)');
    });

    it('InternalApproval — payload {rows, client, metrics, dominantTerm, delivery}', async () => {
      buildWholesaleScenario();
      render(<WholesaleTab />);
      await openExportModal();

      fireEvent.click(screen.getByText('Внутреннее согласование (XLSX)'));
      await waitFor(() => expect(downloadInternalApprovalXLSX).toHaveBeenCalled());

      // ИЗВЕСТНЫЙ БАГ doc-recomputes-base-sum-work (architecture-review.md, documents.tsx:114,314,
      // 485,1040,1402): CalcResult пока не содержит baseSum/basePriceDisplay явно — documents.tsx
      // реконструирует их из payload'а ниже. Фаза 4 добавит явные поля в CalcResult.
      expect(summarizeInternalApproval(vi.mocked(downloadInternalApprovalXLSX).mock.calls[0][0])).toMatchSnapshot(
        'Wholesale InternalApproval payload',
      );
    });
  });

  describe('Contract', () => {
    it('PriceList — PDF и XLSX получают идентичные входные данные', async () => {
      buildContractScenario();
      render(<ContractTab />);
      await openPriceListModal();

      fireEvent.click(await screen.findByText('PDF'));
      await waitFor(() => expect(downloadContractPriceListPDF).toHaveBeenCalled());
      fireEvent.click(screen.getByText('XLSX'));
      await waitFor(() => expect(downloadContractPriceListXLSX).toHaveBeenCalled());

      const pdfArgs = vi.mocked(downloadContractPriceListPDF).mock.calls[0];
      const xlsxArgs = vi.mocked(downloadContractPriceListXLSX).mock.calls[0];

      expect(pdfArgs).toEqual(xlsxArgs);
      expect(summarizePriceListArgs(pdfArgs)).toMatchSnapshot('Contract PriceList args (data, evalSum, clientName, clientInn)');
    });

    it('InternalApproval — payload {rows, client, metrics, dominantTerm, delivery}', async () => {
      buildContractScenario();
      render(<ContractTab />);
      await openExportModal();

      fireEvent.click(screen.getByText('Внутреннее согласование (XLSX)'));
      await waitFor(() => expect(downloadContractInternalApprovalXLSX).toHaveBeenCalled());

      expect(summarizeInternalApproval(vi.mocked(downloadContractInternalApprovalXLSX).mock.calls[0][0])).toMatchSnapshot(
        'Contract InternalApproval payload',
      );
    });
  });

  describe('Agency', () => {
    it('PriceList — PDF и XLSX получают идентичные входные данные', async () => {
      buildAgencyScenario();
      render(<AgencyTab />);
      await openPriceListModal();

      fireEvent.click(await screen.findByText('PDF'));
      await waitFor(() => expect(downloadAgencyPriceListPDF).toHaveBeenCalled());
      fireEvent.click(screen.getByText('XLSX'));
      await waitFor(() => expect(downloadAgencyPriceListXLSX).toHaveBeenCalled());

      const pdfArgs = vi.mocked(downloadAgencyPriceListPDF).mock.calls[0];
      const xlsxArgs = vi.mocked(downloadAgencyPriceListXLSX).mock.calls[0];

      expect(pdfArgs).toEqual(xlsxArgs);
      expect(summarizePriceListArgs(pdfArgs)).toMatchSnapshot(
        'Agency PriceList args (data, paymentTerm, evalSum, clientName, clientInn)',
      );
    });

    it('InternalApproval — payload {rows, client, metrics, dominantTerm, delivery}', async () => {
      buildAgencyScenario();
      render(<AgencyTab />);
      await openExportModal();

      fireEvent.click(screen.getByText('Внутреннее согласование (XLSX)'));
      await waitFor(() => expect(downloadAgencyInternalApprovalXLSX).toHaveBeenCalled());

      expect(summarizeInternalApproval(vi.mocked(downloadAgencyInternalApprovalXLSX).mock.calls[0][0])).toMatchSnapshot(
        'Agency InternalApproval payload',
      );
    });
  });
});
