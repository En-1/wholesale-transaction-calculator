# Quickstart: проверка Фазы 0

## Гейты (должны быть зелёными)

```bash
npm run typecheck:strict   # tsc --noEmit, exit 0, 0 ошибок
npm run lint               # eslint . --max-warnings=0
npm test                   # vitest run (0 тестов ок)
npm run build              # vite build проходит
```

## Проверка активности гейта (SC-002)

Временно внести ошибку `exhaustive-deps` (убрать зависимость из `useMemo`/`useEffect`) →
`npm run lint` должен упасть. Откатить.

## env-endpoint (SC-003)

Задать `VITE_SCRIPT_URL` в `.env` → приложение использует его; без переменной — fallback на текущий литерал.

## Инвариант поведения (SC-004, FR-007)

Golden-мастера нет. Ручная сверка: запустить `npm run dev`, воспроизвести по одной сделке на вкладку
из [docs/test-scenarios.md](../../docs/test-scenarios.md):
- **S1/S2** — вкладка ДКП (Опт)
- **S3** — Подряд
- **S4** — Агентский

Сверить сводный борд (Товарооборот / Валовая / Чистая / Маржинальность) и строки таблицы —
числа обязаны совпасть до и после правок.
