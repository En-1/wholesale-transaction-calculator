/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Endpoint внешнего API (прайс/скоринг/акции). См. .env.example и shared.tsx (SCRIPT_URL). */
  readonly VITE_SCRIPT_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
