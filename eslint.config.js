// Flat config (ESLint 9) — Фаза 0, гейт качества.
// Правила энфорсят строгий стек проекта (см. конституцию §II–III):
//   - exhaustive-deps=error — страж расчёта в useMemo;
//   - no-restricted-* — запрет DOM-мутаций и нативных диалогов.
// Расширение стека и ретайпинг any-границы — Фазы 2/4, вне Фазы 0.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';

// Запрет прямых DOM-мутаций и нативных диалогов (конституция §III).
const noRestrictedProperties = [
  { object: 'document', property: 'getElementById', message: 'DOM-мутации запрещены: используйте React ref/state.' },
  { object: 'document', property: 'querySelector', message: 'DOM-мутации запрещены: используйте React ref/state.' },
  { object: 'document', property: 'querySelectorAll', message: 'DOM-мутации запрещены: используйте React ref/state.' },
  { object: 'document', property: 'addEventListener', message: 'Нативные слушатели запрещены: используйте React-события/эффекты.' },
];

export default tseslint.config(
  // Линтуем прикладной код (src). Node-тулинг (хуки .claude/*.mjs, конфиги сборщика)
  // управляется отдельно и не подчиняется браузерным правилам стека.
  { ignores: ['dist', 'node_modules', '.npm-cache', '.claude/**', '**/*.mjs', '**/*.config.js', '**/*.config.ts', 'vite.config.ts'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      // React Hooks — ядро гейта.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // Any-граница: baseline (documents.tsx + ClientEditBlock/migrate) выключен отдельно ниже.
      '@typescript-eslint/no-explicit-any': 'warn',
      // Запрет DOM-мутаций и нативных диалогов.
      'no-restricted-properties': ['error', ...noRestrictedProperties],
      'no-restricted-globals': [
        'error',
        { name: 'alert', message: 'Нативные диалоги запрещены: используйте GlobalConfirm/sonner.' },
        { name: 'confirm', message: 'Нативные диалоги запрещены: используйте GlobalConfirm.' },
        { name: 'prompt', message: 'Нативные диалоги запрещены: используйте форму/модалку.' },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "CallExpression[callee.object.name='document'][callee.property.name='addEventListener']", message: 'Нативные слушатели запрещены: используйте React-эффекты.' },
      ],
      // Базовый no-unused-vars шумит на TS-типах — выключен в пользу TS-aware правила ниже
      // (closeout-013): намеренно неиспользуемое — через префикс '_' (argsIgnorePattern/varsIgnorePattern).
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // no-undef дублирует проверку TS и ложно срабатывает на namespace React/типах — за tsc.
      'no-undef': 'off',
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    // Фаза 4 (фича 010): граница «вкладка↔документ» дотипизирована (PriceListRow/ScoringPivot/
    // *InternalApprovalPayload вместо any) — baseline `off` снят, включён `error`. Дрейф поля
    // расчёта теперь ловится компиляцией/линтом, а не тихим undefined→NaN в клиентском документе.
    files: ['src/documents.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
);
