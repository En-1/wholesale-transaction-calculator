# Task-spec: Фаза 2 — вынос чистого расчётного ядра `src/calc.ts`

_По шаблону [templates/task-spec.md](../templates/task-spec.md). Фаза 2 из
[refactoring-roadmap.md](refactoring-roadmap.md). Предусловие — Фаза 1 (закрыта: golden-master зелёный,
97 тестов, хук `posttool-check` активен). **Behavior-preserving под защитой golden-master.**_

## Модель и эффорт (экономия токенов)

- **База: Sonnet, эффорт high.** Шаги 1–4 (ClientEditBlock, примитивы, скоринг/цены/транши,
  `buildCalculatorRows`) — механический дедуп под сеткой golden-master; Sonnet/high достаточно.
- **⏸️ ПЕРЕКЛЮЧЕНИЕ (1×↑, перед шагом 5):** останови фазу, попроси человека `/model → Opus/high`,
  дождись «продолжай». Шаги 5 (три `compute*Deal`) и 6 (обратные формулы из редьюсеров) + `/speckit-verify`
  (formula-verifier) — на **Opus**: тонкое сохранение поведения, ловушки разошедшихся копий. Возврат на
  Sonnet не требуется (фаза завершается верификацией/ревью на Opus).
- Extra-эффорт НЕ нужен — golden-master служит сеткой; `high` покрывает.

## Что нужно сделать

Вынести финансовые формулы из `useMemo`-тел вкладок и из zustand-редьюсеров в один чистый плоский
модуль `src/calc.ts` (без импорта React/zustand); `useMemo`/редьюсеры становятся тонкими обёртками,
которые лишь вызывают функции ядра. Поведение — бит-в-бит прежнее (доказывается зелёным golden-master).

## Зачем это нужно

Корневая причина техдолга (см. [architecture-review.md](architecture-review.md) §0): расчёт нельзя
вызвать/протестировать без рендера, формулы дублируются (скоринг ≥6×, safeLoss 8×, calculatorRows 3×)
и пересчитываются в документах — отсюда тихие расхождения. Единый источник истины делает формулы
тестируемыми напрямую, устраняет дубли и готовит почву для безопасной починки багов (Фаза 3) и
«документ==экран» (Фаза 4).

## Что входит в задачу

Порядок — от безопасного к рискованному (`safe-extraction-order`), golden после **каждого** шага зелёный:

1. **`ClientEditBlock` → `shared.tsx`** (нулевой риск, чистый UI, типизировать пропсы вместо `any`)
   (`client-edit-block-triplicated-identical`).
2. **Чистые примитивы → `calc.ts`** (+юнит-тесты): `clampLoss`, `metalPricePerGram`, `getBasePurity`,
   `getNds`, `extractNumberFromCell`, `buildRowKey`; заменить все копии
   (`safeloss-metalprice-copy-expression`, `extract-number-and-import-cloned`).
   **⚠️ Извлекать ТЕКУЩЕЕ поведение дословно, не «улучшая»:** `clampLoss` = существующее
   `x>=1?0.9999:x` (односторонний — двусторонний это Фаза 3); `getNds` = `parseNum(...)||1.2` и
   применять его **только там, где fallback уже есть**. Агентский `applyMassAction` (`shared.tsx:1853`)
   сейчас БЕЗ fallback (баг `agency-nds-no-fallback`) — **оставить как есть** до Фазы 3, иначе golden
   покраснеет (поведение изменится вне объёма).
3. **Скоринг/цены/транши → `calc.ts`:** `buildScoringMap`, `pickTier`, `computeEvalSum`,
   `buildWeightedPriceMap`, `buildTrancheSchedule` — заменить **все ≥6 вхождений**, включая
   `priceListTable` обеих зон (`scoring-logic-triplicated`, `scoringmap-build-block-quadruplicated`,
   `pricelist-scoringpivot-shared-skeleton`, `tranche-schedule-loop-duplicated`).
4. **`buildCalculatorRows(exportData, opts)` → `calc.ts`** — три вкладки зовут с флагами
   (`includeSilver`/`includeDiamonds`/`metalOrder`/`diamondsFirst`) (`calculatorrows-triplicated-identical`).
5. **Три РАЗДЕЛЬНЫЕ чистые функции** `computeWholesaleDeal` / `computeContractDeal` / `computeAgencyDeal`
   в `calc.ts`; `useMemo` вкладки → `return computeXxxDeal(...)`. **НЕ** сливать в один параметризованный
   проход: сохранить двухпроходность Agency, двойную корзину/`metalDeltas` Опта
   (`no-pure-calc-layer`, `calc-locked-in-usememo`, `agency-twopass-share-weighting-must-stay`).
6. **Обратные формулы → `calc.ts`:** `discountForTargetMargin`/`discountForTargetPrice`/`calculateGoldPrice`;
   редьюсеры `applyMassAction`/сеттеры делегируют арифметику (`formulas-in-zustand-reducers`,
   `crossstore-goldprice-getstate`). Стор по-прежнему владеет `set()`/историей.

## Как понять, что задача готова

- [ ] `src/calc.ts` существует, **чистый** (нет `import` React/zustand/DOM); экспортирует примитивы +
      `computeWholesaleDeal`/`computeContractDeal`/`computeAgencyDeal` + обратные формулы.
- [ ] Все перечисленные дубли заменены вызовами ядра (скоринг ≥6×, safeLoss 8×, calculatorRows 3×,
      транши, обратные формулы, `calculateGoldPrice`).
- [ ] `useMemo`-тела вкладок и редьюсеры-обёртки лишь делегируют в `calc.ts`.
- [ ] **golden-master зелёный бит-в-бит** (`npm run test:golden`) — снапшоты Фазы 1 НЕ изменились
      (это и есть доказательство сохранения поведения; изменение снапшота = STOP, разбор).
- [ ] Новые юнит-тесты на `calc.ts`: примитивы (табличные края) + `computeXxxDeal` на пиновой фикстуре.
- [ ] `typecheck:strict` и `lint` зелёные; `npm test` зелёный.

## Что точно не входит

- **Починка багов** (`agency-nds-no-fallback`, `safeloss-one-sided-clamp`, унификация клэмпа скидки) — Фаза 3.
- **«Документ==экран»** (вынос `baseSum`/`basePriceDisplay` в `CalcResult`, единое округление) — Фаза 4.
- Фабрика стора / persist-migrate — Фаза 5. Дедуп UI-компонентов (кроме `ClientEditBlock`) — Фаза 6.
- Любое изменение чисел/вывода. Если golden требует обновления — значит поведение поехало, это ошибка.

## Ограничения

- `calc.ts` — плоский файл-сиблинг в `src/` (flat сохраняется), **без** React/zustand — как уже вынесенные
  в `shared.tsx` хелперы/`VirtualizedTable`. Правило «расчёт в `useMemo`» соблюдается: `useMemo` остаётся
  и делегирует в чистую функцию. **Трение с «вся логика вкладки в одном файле»** — снять коротким ADR
  ([templates/adr-template.md](../templates/adr-template.md)) на `/speckit-plan`: зафиксировать `calc.ts`
  как одобренный flat-модуль ядра.
- **Behavior-preserving строго:** golden-master (Фаза 1) — контракт. Хук `posttool-check` уже гоняет
  `test:golden` на каждую правку расчётных файлов — красный снапшот виден сразу.
- Строгий стек не меняется (функц. React, Tailwind, inline SVG, split zustand, без DOM-мутаций).
- Гейт `guard-src`: правка `src/` — только под активной spec-kit фичей (открыть `/speckit-specify`, фича 008).

## Требования и трассировка

- `REQ-2.1` — `calc.ts` чистый и полный → проверка: нет импортов React/zustand; экспортирует ядро; `tsc` зелёный.
- `REQ-2.2` — дубли устранены → проверка: grep не находит повторов scoringMap/safeLoss/calculatorRows вне `calc.ts`.
- `REQ-2.3` — вкладки/редьюсеры делегируют → проверка: тела `useMemo`/`applyMassAction` зовут `calc.*`.
- `REQ-2.4` — поведение сохранено → проверка: `npm run test:golden` зелёный, снапшоты Фазы 1 без изменений.
- `REQ-2.5` — ядро покрыто юнит-тестами → проверка: тесты `calc.ts` (примитивы + `computeXxxDeal` на фикстуре).
- `REQ-2.6` — гейты зелёные → проверка: `typecheck:strict`, `lint`, `npm test` exit 0.

## Риск

**Средний** — самый крупный вынос, но под сеткой golden-master. Главная ловушка: механическая «замена
всех копий» может **случайно унифицировать разошедшееся поведение** (Агентский НДС без fallback, варианты
клэмпа) и незаметно изменить числа — golden это ловит (снапшот краснеет). Правило: расхождения сохраняем
как есть до Фазы 3; при красном golden — STOP и разбор, а не обновление снапшота. Рендер-зависимость снята
ещё Фазой 1.

## Что нужно проверить перед сдачей

- `npm run test:golden` зелёный и снапшоты не тронуты (`git diff` по `tests/golden/__snapshots__/` пуст).
- `npm test` (весь набор), `typecheck:strict`, `lint` — зелёные.
- `calc.ts` не импортирует React/zustand (grep); формулы не остались продублированными во вкладках.
- `/speckit-verify` (formula-verifier): трасса `REQ→код→проверка` для каждого перенесённого блока;
  `/speckit-review` (code-reviewer) на diff. ADR по `calc.ts` приложен.

## Допустимые отклонения

- Если поэтапная замена где-то ломает golden **не из-за ошибки, а из-за реально разошедшихся копий** —
  зафиксировать место, оставить исходную (текущую) форму на этом сайте, пометить TODO на Фазу 3, golden
  оставить зелёным. Не «чинить» в рамках Фазы 2.
- Порядок шагов 2–4 можно варьировать, но шаг 5 (`computeXxxDeal`) — только после примитивов/скоринга и с
  зелёным golden; шаги коммитить по одному (маленький diff для code-reviewer, легко откатить).
- Если объём велик — разбить на под-коммиты внутри фичи 008 (по шагам 1→6), каждый с зелёным golden.
