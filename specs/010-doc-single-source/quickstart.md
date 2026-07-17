# Quickstart: проверка фичи 010 «Документ == экран»

Как убедиться, что фаза сделана правильно (DoD). Порядок — по частям A→F, под-коммит на часть.

## Команды

```bash
npm run typecheck:strict     # strict tsc, 0 ошибок
npm run lint                 # eslint, 0 warnings (no-explicit-any:error на documents.tsx)
npm test                     # весь vitest (unit + golden)
npm run test:golden          # только golden-master (быстрая петля при обновлении снапшотов)
```

## Пофазная проверка

1. **A (calc.ts):** `*CalcResult` содержит `baseSum`/`basePriceDisplay`/`pricePerGram`; Подряд —
   `virtualRevenue`/`virtualRowMargin`. `npm run test:golden` → `dealCalculations`-снапшоты меняются
   ТОЛЬКО добавлением ключей (значения существующих без сдвига). Обновить `vitest -u`, ревью diff.
2. **B (documents.tsx без арифметики):**
   ```bash
   grep -nE "sumDeal ?/ ?\(1 ?-|avgPrice ?\* ?\(1 ?\+|avgWorkPrice ?\* ?[^;]*massDeal" src/documents.tsx
   ```
   → 0 расчётных совпадений (только форматирование готовых полей).
3. **C (шапка):** открыть прайс-лист на экране (Опт/Агент) — есть «Условия: …, наценка X%»; выгрузить
   PDF и XLSX — та же строка; Подряд — без строки наценки. База прайса == сырой avgPrice в PDF/XLSX/экране.
4. **D (округление/скидка/цвет):** `formatMoneyPlain` в `shared.tsx` + юнит-тест; PDF без `Math.round`;
   скидка везде доля+`0.0%`; `resolveLossBg` — один хелпер + именованные ARGB.
5. **E (типы):** `typecheck:strict`+`lint` зелёные; `documents.tsx` без `any`;
   `grep -n "no-explicit-any" eslint.config.*` → для documents.tsx `error`.
6. **F (импорт):** импорт XLSX матчит через `buildRowKey`; несопоставленная строка → `console.warn` с
   ключом; пустой `result` → тихий 0 (без изменения).

## Гейты перед MR (Opus, пин)

```
/speckit-analyze   # согласованность spec↔plan↔tasks
/speckit-verify    # formula-verifier: «документ == экран» по каждому REQ-4.x
/speckit-review    # code-reviewer: стек, presentation-only, no-any
```

## Критерий «готово» (DoD)

- База прайса PDF==XLSX==экран (сырой avgPrice); шапка условий с наценкой (Опт/Агент).
- `documents.tsx` без арифметики (grep); граница без `any`; `no-explicit-any:error`.
- Несвязанные golden байт-в-байт; целевые — задокументированы, frozen-комментарии Фазы 1 сняты (→Фаза 4).
- Долг Подряда закрыт; `typecheck:strict`/`lint`/`test` зелёные; formula-verifier + code-review PASS.
