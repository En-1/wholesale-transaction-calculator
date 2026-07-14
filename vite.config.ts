import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    css: false,
    globals: false,
    // Без этого vi.fn()-моки documents.tsx копят .mock.calls между it()-блоками одного файла —
    // второй сценарий в файле читал бы вызов из первого (нашли эмпирически на S1/S2 Wholesale).
    clearMocks: true,
  },
  server: {
    host: '0.0.0.0',
    port: 8080,
    strictPort: true,
    watch: {
      // В Docker bind-mount события inotify пропадают — переходим на polling.
      usePolling: true,
      interval: 300,
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 8080,
    strictPort: true,
  },
});
