/**
 * @file calc.ts
 * @summary Чистое расчётное ядро калькулятора оптовых сделок (единый источник истины формул).
 *
 * ЧИСТЫЙ МОДУЛЬ (ADR-001, фича 008-calc-core, Фаза 2 рефакторинга):
 * - НЕ импортирует React / zustand / DOM (`window`/`document`). Только `import type` из ./shared
 *   (интерфейсы) и чистые функции. Проверяется grep-ом (DoD REQ-2.1).
 * - Поведение формул — бит-в-бит как в исходных useMemo/редьюсерах (контракт: golden-master Фазы 1).
 *   Разошедшиеся копии сохранены дословно (Агентский НДС без fallback, односторонний clampLoss,
 *   pickTier-fallback на call-site) — их починка вне объёма (Фаза 3).
 *
 * Направление зависимостей: shared.tsx → calc.ts (runtime); calc.ts → shared.tsx (только типы).
 */

// ==========================================
// 1. PURE PARSERS (перенесены из shared.tsx §11; shared ре-экспортирует их отсюда)
// ==========================================

export function parseNum(val: unknown): number {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return val;
  const str = String(val).replace(/\s/g, '').replace(',', '.');
  const num = parseFloat(str);
  return Number.isNaN(num) ? 0 : num;
}

export function parsePercent(val: unknown): number {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return val > 1 ? val / 100 : val;
  const str = String(val).replace(/\s/g, '').replace(',', '.');
  const num = parseFloat(str);
  if (Number.isNaN(num)) return 0;

  return str.includes('%') || num > 1 ? num / 100 : num;
}

export function parseUserInputPercent(val: unknown): number {
  if (val === undefined || val === null || val === '') return 0;
  const str = String(val).replace(/,/g, '.').replace(/[^\d.-]/g, '');
  const num = parseFloat(str);
  return Number.isNaN(num) ? 0 : num / 100;
}
