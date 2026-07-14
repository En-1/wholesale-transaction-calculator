import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { resetStores } from './helpers/resetStores';

afterEach(() => {
  cleanup();
  resetStores();
  localStorage.clear();
});

// @tanstack/react-virtual требует ResizeObserver при монтировании; jsdom его не реализует
// (research.md D11). Виртуализация в тесте вернёт нулевые размеры — не важно, строки таблицы
// не скрапятся (характеризация идёт через payload documents.tsx и невиртуализованные виджеты).
if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverStub {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
}
