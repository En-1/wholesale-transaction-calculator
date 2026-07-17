import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WholesaleTab } from '../../src/WholesaleTab';
import { AgencyTab } from '../../src/AgencyTab';
import { useWholesaleStore, useAgencyStore, useApiStore } from '../../src/shared';
import { buildWholesaleScenario, buildAgencyScenario } from '../helpers/scenarios';

vi.mock('../../src/documents', () => ({
  downloadSpecificationPDF: vi.fn(),
  downloadSpecificationXLSX: vi.fn(),
  downloadScoringPDF: vi.fn(),
  downloadScoringXLSX: vi.fn(),
  downloadPriceListPDF: vi.fn(),
  downloadPriceListXLSX: vi.fn(),
  downloadInternalApprovalXLSX: vi.fn(),
  downloadImportTemplateXLSX: vi.fn(),
  downloadAgencySpecificationPDF: vi.fn(),
  downloadAgencySpecificationXLSX: vi.fn(),
  downloadAgencyPriceListPDF: vi.fn(),
  downloadAgencyPriceListXLSX: vi.fn(),
  downloadAgencyInternalApprovalXLSX: vi.fn(),
  downloadAgencyImportTemplateXLSX: vi.fn(),
}));

function triggerMassAction(type: 'margin' | 'discount' | 'price', value: string, store: typeof useWholesaleStore | typeof useAgencyStore) {
  store.getState().setMassActionType(type);
  store.getState().setMassActionValue(value);
  fireEvent.click(screen.getByText('Применить'));
}

describe('Обратная маржа applyMassAction — target=0 (no-op guard) / target=0.99 (docs/phase-1-task-spec.md REQ-1.5)', () => {
  describe('Wholesale', () => {
    it('target=0 (margin) — известный факт: guard `val===0 && type!==\'discount\'` (shared.tsx:1381-1382) делает вызов НО-ОП, discount НЕ пересчитывается на 0', async () => {
      buildWholesaleScenario();
      render(<WholesaleTab />);
      const before = { ...useWholesaleStore.getState().rowInputs };

      triggerMassAction('margin', '0', useWholesaleStore);
      await waitFor(() => {
        expect(useWholesaleStore.getState().rowInputs).toEqual(before);
      });
    });

    it('target=0 (price) — тот же guard: НО-ОП', async () => {
      buildWholesaleScenario();
      render(<WholesaleTab />);
      const before = { ...useWholesaleStore.getState().rowInputs };

      triggerMassAction('price', '0', useWholesaleStore);
      await waitFor(() => {
        expect(useWholesaleStore.getState().rowInputs).toEqual(before);
      });
    });

    it('target=0.99 (margin) — граница внутреннего клэмпа Math.min(target,0.99) (shared.tsx:1401)', async () => {
      buildWholesaleScenario();
      render(<WholesaleTab />);

      triggerMassAction('margin', '99', useWholesaleStore);
      await waitFor(() => {
        const rows = useWholesaleStore.getState().rowInputs;
        expect(Object.values(rows).some((r) => r.manualDiscount !== '')).toBe(true);
      });

      expect(useWholesaleStore.getState().rowInputs).toMatchSnapshot('Wholesale target=0.99 margin — manualDiscount по строкам');
    });
  });

  describe('Agency', () => {
    it('target=0 (margin) — тот же guard во всех трёх сторах: НО-ОП (shared.tsx:1837-1838)', async () => {
      buildAgencyScenario();
      render(<AgencyTab />);
      const before = { ...useAgencyStore.getState().agencyRowInputs };

      triggerMassAction('margin', '0', useAgencyStore);
      await waitFor(() => {
        expect(useAgencyStore.getState().agencyRowInputs).toEqual(before);
      });
    });

    it('target=0 (price) — тот же guard: НО-ОП', async () => {
      buildAgencyScenario();
      render(<AgencyTab />);
      const before = { ...useAgencyStore.getState().agencyRowInputs };

      triggerMassAction('price', '0', useAgencyStore);
      await waitFor(() => {
        expect(useAgencyStore.getState().agencyRowInputs).toEqual(before);
      });
    });

    it('target=0.99 (margin) — граница внутреннего клэмпа Math.min(target,0.99) (shared.tsx:1856)', async () => {
      buildAgencyScenario();
      render(<AgencyTab />);

      triggerMassAction('margin', '99', useAgencyStore);
      await waitFor(() => {
        const rows = useAgencyStore.getState().agencyRowInputs;
        expect(Object.values(rows).some((r) => r.manualDiscount !== '')).toBe(true);
      });

      expect(useAgencyStore.getState().agencyRowInputs).toMatchSnapshot('Agency target=0.99 margin — manualDiscount по строкам');
    });

    it('REQ-3.1 (Фаза 3, фича 009): пустой "НДС Россия" -> фолбэк ||1.2 (getNds) в обратной марже Агента (shared.tsx:1879,1881); скидка КОНЕЧНА, не NaN/Infinity. Закрыт баг agency-nds-no-fallback (был заморожен в Фазе 1)', async () => {
      buildAgencyScenario();
      // Затираем НДС в живом сторе (уже засеянном фикстурой), не в самой фикстуре на диске.
      const constWithoutNds = { ...useApiStore.getState().const };
      constWithoutNds.parsed = { ...constWithoutNds.parsed, 'НДС Россия': '' };
      useApiStore.setState({ const: constWithoutNds });

      render(<AgencyTab />);
      triggerMassAction('margin', '99', useAgencyStore);

      await waitFor(() => {
        const rows = useAgencyStore.getState().agencyRowInputs;
        expect(Object.values(rows).some((r) => r.manualDiscount !== '')).toBe(true);
      });

      const discounts = Object.fromEntries(
        Object.entries(useAgencyStore.getState().agencyRowInputs).map(([id, input]) => [id, input.manualDiscount]),
      );
      // REQ-3.1: каждое значение — конечное число (фолбэк НДС устранил NaN/Infinity на всю сделку).
      for (const v of Object.values(discounts)) {
        expect(v).not.toBe('NaN');
        expect(Number.isFinite(parseFloat(v as string))).toBe(true);
      }
      expect(discounts).toMatchSnapshot('Agency НДС=\'\' target=0.99 margin — manualDiscount (конечно; фолбэк getNds ||1.2, REQ-3.1)');
    });
  });
});
