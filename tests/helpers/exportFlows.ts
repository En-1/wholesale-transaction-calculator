import { expect, type Mock } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';

/**
 * Открывает модалку «Экспорт» (кнопка «Экспорт», общая для трёх вкладок) и последовательно
 * триггерит «Calculator»-экспорт PDF и XLSX (кнопки «PDF Спецификация»/«XLSX Спецификация»),
 * дожидаясь вызова соответствующего замоканного download*. Принимает реальные (замоканные через
 * vi.mock) download*-функции — благодаря vi.mock их тип остаётся исходным, а вызов остаётся mock'ом
 * во время выполнения; `Mock` здесь используется только чтобы типизировать доступ к `toHaveBeenCalled`.
 */
export async function exportCalculatorSpecification(
  pdfMock: Mock,
  xlsxMock: Mock,
) {
  fireEvent.click(screen.getByText('Экспорт'));
  fireEvent.click(await screen.findByText('PDF Спецификация'));
  await waitFor(() => expect(pdfMock).toHaveBeenCalled());
  fireEvent.click(screen.getByText('XLSX Спецификация'));
  await waitFor(() => expect(xlsxMock).toHaveBeenCalled());
}
