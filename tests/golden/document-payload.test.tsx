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
  return rows.map(({ rawRows: _rawRows, ...rest }) => rest);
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

      // СВЕДЕНО в Фазе 4 (фича 010): pricelist-base-price-pdf-vs-screen-xlsx, rounding-only-in-pdf,
      // discount-representation-pdf-vs-xlsx закрыты — PDF больше НЕ домножает avgPrice на наценку
      // (база == сырой avgPrice == экран == XLSX; наценка раскрыта шапкой прайса, аргумент markupPrice),
      // округление денег единым formatMoneyPlain на слое представления, скидка единообразно долей/formatPercent.
      // doc-basesum-negative снят: базовая сумма приходит готовым полем calc.baseSum (устойчиво при
      // finalDiscount>1), documents.tsx не реконструирует sumDeal/(1-finalDiscount).
      // Граница по-прежнему подтверждает идентичность аргументов PDF/XLSX; markupPrice — новый аргумент.
      expect(pdfArgs).toEqual(xlsxArgs);
      expect(summarizePriceListArgs(pdfArgs)).toMatchSnapshot('Wholesale PriceList args (data, paymentTerm, evalSum)');
    });

    it('InternalApproval — payload {rows, client, metrics, dominantTerm, delivery}', async () => {
      buildWholesaleScenario();
      render(<WholesaleTab />);
      await openExportModal();

      fireEvent.click(screen.getByText('Внутреннее согласование (XLSX)'));
      await waitFor(() => expect(downloadInternalApprovalXLSX).toHaveBeenCalled());

      // СВЕДЕНО в Фазе 4 (фича 010): doc-recomputes-base-sum-work закрыт — CalcResult теперь содержит
      // baseSum/pricePerGram (см. ключи в снапшоте calc); documents.tsx их только
      // форматирует, не реконструирует. Граница типизирована (WholesaleInternalApprovalPayload, без any).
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

      // Closeout-014 (REQ-014.2): PDF прайс-лист обезличен — Клиент/ИНН убраны из компонента и
      // сигнатуры целиком (решение владельца), XLSX-прайс НЕ трогается (вне скоупа) и продолжает
      // принимать clientName/_clientInn как раньше. Граница по-прежнему подтверждает идентичность
      // общих для PDF/XLSX полей (data, evalSum).
      expect(pdfArgs).toEqual(xlsxArgs.slice(0, 2));
      expect(summarizePriceListArgs(pdfArgs)).toMatchSnapshot('Contract PriceList PDF args (data, evalSum)');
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

      // Closeout-014 (REQ-014.2): PDF прайс-лист обезличен — Клиент/ИНН убраны из компонента и
      // сигнатуры целиком (решение владельца), XLSX-прайс НЕ трогается (вне скоупа) и продолжает
      // принимать clientName/_clientInn как раньше. clientName/clientInn занимают позиции 3-4 в
      // xlsxArgs (markupPrice сдвинут на позицию 5), поэтому сравниваем общие поля поимённо, а не
      // срезом массива.
      const [pdfData, pdfPaymentTerm, pdfEvalSum, pdfMarkupPrice] = pdfArgs;
      const [xlsxData, xlsxPaymentTerm, xlsxEvalSum, , , xlsxMarkupPrice] = xlsxArgs;
      expect(pdfData).toEqual(xlsxData);
      expect(pdfPaymentTerm).toEqual(xlsxPaymentTerm);
      expect(pdfEvalSum).toEqual(xlsxEvalSum);
      expect(pdfMarkupPrice).toEqual(xlsxMarkupPrice);
      expect(summarizePriceListArgs(pdfArgs)).toMatchSnapshot(
        'Agency PriceList PDF args (data, paymentTerm, evalSum, markupPrice)',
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
