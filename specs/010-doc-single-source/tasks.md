---
description: "Task list — фича 010 «Документ == экран» + шапка условий прайса (Фаза 4)"
---

# Tasks: «Документ == экран» + шапка условий прайса (Фаза 4)

**Input**: `specs/010-doc-single-source/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Организация:** по частям A→F (естественные кластеры правок; см. phase-4-task-spec). Каждая часть —
под-коммит. Story-метки [US1..US6] — для трассы к spec.md. Golden обновляется пофазно (`vitest -u` +
ревью diff), НЕ в конце.

**Тесты:** проект уже под golden-master (Фаза 1). Новые тесты — только точечно (форматтер + при
необходимости характеризация); TDD не требуется. Golden-снапшоты обновляются осознанно.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: можно параллельно (разные файлы, нет зависимостей от незавершённого).
- Пути — абсолютные от корня репозитория.

---

## Phase 1: Setup (базовая линия)

**Purpose**: зафиксировать зелёную отправную точку до правок.

- [ ] T001 Прогнать `npm run typecheck:strict && npm run lint && npm test` — зафиксировать зелёную базу (97+ тестов) перед началом; при красном — STOP и разбор до правок.
- [ ] T002 Прочитать frozen-комментарии Фазы 1 в `tests/golden/document-payload.test.tsx` (строки ~110-135) — список известных расхождений, которые фаза обязана свести и отметить.

**Checkpoint**: база зелёная, известные расхождения выписаны.

---

## Phase 2: Foundational — Часть A: единый источник в `calc.ts` (US1, US6)

**⚠️ БЛОКИРУЕТ части B/C/E** — документы читают поля отсюда. Считать поля с ПОЛНОЙ точностью (НЕ округлять).

**Goal**: `*CalcResult` содержит `baseSum`/`basePriceDisplay`/`pricePerGram`; Подряд — `virtualRevenue`/`virtualRowMargin`.

**Independent Test**: golden `dealCalculations` меняется ТОЛЬКО добавлением ключей; значения существующих — без сдвига.

- [ ] T003 [US1] В `src/calc.ts` расширить интерфейс `CalcResult` (Опт): добавить `baseSum: number`, `basePriceDisplay: number`, `pricePerGram: number` (§1 data-model).
- [ ] T004 [US1] В `src/calc.ts` расширить `ContractCalcResult`: добавить `baseSum`, `basePriceDisplay`, `pricePerGram`, `virtualRevenue`, `virtualRowMargin`.
- [ ] T005 [US1] В `src/calc.ts` расширить `AgencyCalcResult`: добавить `baseSum`, `basePriceDisplay`, `pricePerGram`.
- [ ] T006 [US1] В `computeWholesaleDeal` (`src/calc.ts`) вычислить и записать `baseSum` (`massPlan>0 ? massDeal*avgs.avgPrice*(1+markupPrice) : sumPlan*(1+markupPrice)`), `basePriceDisplay=avgs.avgPrice`, `pricePerGram=massDeal>0?sumDeal/massDeal:0` — в init-объект (неактивная строка: baseSum=0, pricePerGram=0, basePriceDisplay=avgs.avgPrice) и в `Object.assign` активной ветки.
- [ ] T007 [US1] В `computeContractDeal` (`src/calc.ts`) записать `baseSum=avgs.avgWorkPrice*massDeal`, `basePriceDisplay=avgs.avgWorkPrice`, `pricePerGram=massDeal>0?sumDeal/massDeal:0`, и сохранить уже вычисляемые `virtualRevenue`/`virtualRowMargin` (`virtualMargin`) в результат (init + `Object.assign`).
- [ ] T008 [US1] В `computeAgencyDeal` (`src/calc.ts`) записать `baseSum=avgs.avgWorkPrice*massDeal`, `basePriceDisplay=avgs.avgWorkPrice`, `pricePerGram=massDeal>0?workSum/massDeal:0` (init + `Object.assign`).
- [ ] T009 [US6] В `src/ContractTab.tsx` (`totalMetrics`, строки ~334-350) переписать сводку: суммировать `res.virtualRowMargin` и `res.virtualRevenue + res.massDeal*res.baseMetal` вместо локального пересчёта `virtualWorkRevenue`/`virtualRevenue`; снять комментарий-долг Фазы 4 (заменить на «закрыто, фича 010»).
- [ ] T010 [P] [US1] Добавить юнит-тесты в `tests/unit/` на новые поля `calc.ts` (`baseSum`/`basePriceDisplay`/`pricePerGram` на одном активном/неактивном кейсе каждой вкладки; Подряд `virtualRevenue`/`virtualRowMargin`).
- [ ] T011 [US1] `npm run test:golden`; обновить `wholesale/contract/agency.dealCalculations.snap` (`vitest -u`) — убедиться, что diff = ТОЛЬКО добавленные ключи (значения существующих не сдвинулись); проверить `edge-cases.snap` тем же критерием; `reverse-margin.snap` — без изменений. Любой сдвиг значения = STOP.

**Checkpoint**: ядро — единый источник; golden dealCalculations «+ключи». Долг Подряда закрыт.

---

## Phase 3: Часть B — документы читают готовые поля, без арифметики (US1, US3)

**Goal**: `documents.tsx` не пересчитывает; база прайса PDF == экран/XLSX (сырой avgPrice).

**Independent Test**: `grep` по `documents.tsx` не находит `sumDeal/(1-` и `avgPrice*(1+`; PDF/XLSX/экран дают одну базу.

- [ ] T012 [US1] В `src/documents.tsx` `SpecificationPDF` (строка ~114) и `downloadSpecificationXLSX` (строка ~649): заменить `baseSumTotal = sumDeal/(1-finalDiscount)` на `calc.baseSum`.
- [ ] T013 [US1] В `src/documents.tsx` `ContractSpecificationPDF` (~314), `downloadContractSpecificationXLSX` (~1040), `AgencySpecificationPDF` (~485), `downloadAgencySpecificationXLSX` (~1402): заменить локальный `baseWorkSum = calc.avgs.avgWorkPrice*calc.massDeal` на `calc.baseSum`.
- [ ] T014 [US1] В `src/documents.tsx` `PriceListPDF` (~254): убрать `basePrice0 = row.avgPrice*(1+markupPrice)` → выводить сырой `row.avgPrice` (== XLSX/экран). (Закрывает `pricelist-base-price-pdf-vs-screen-xlsx`.)
- [ ] T015 [US3] В `src/documents.tsx` `downloadInternalApprovalXLSX` (~895), `downloadContractInternalApprovalXLSX` (~1259), `downloadAgencyInternalApprovalXLSX` (~1586): заменить локальный `pricePerGram`/`workPerGram = c.sumDeal/c.massDeal` на `c.pricePerGram` (правило «бриллиант → null» ОСТАВИТЬ как представление: `row.groupName==='Бриллианты' ? null : c.pricePerGram`).
- [ ] T016 [US3] `grep -nE "sumDeal ?/ ?\(1 ?-|avgPrice ?\* ?\(1 ?\+|avgWorkPrice ?\*[^;]*massDeal" src/documents.tsx` → 0 расчётных совпадений. Зафиксировать в трассе.
- [ ] T017 [US1] `npm run test:golden`; `document-payload.snap` InternalApproval — diff = «+ключи calc»; PriceList args пока без изменений (markup добавится в части C). Обновить осознанно.

**Checkpoint**: документы — presentation-only для базовых величин; база прайса сведена.

---

## Phase 4: Часть C — шапка условий прайса (US2)

**Goal**: «Условия: <условие>, наценка X%» в PDF+XLSX+экране (Опт/Агент); Подряд — без строки наценки.

**Independent Test**: строка шапки с наценкой присутствует во всех трёх выводах Опт/Агент; Подряд без неё.

- [ ] T018 [US2] В `src/WholesaleTab.tsx`: вынести вычисленную `markupPrice` активного условия (строки ~542-544) в значение, передаваемое в документ; добавить `markupPrice` аргументом в вызовы `downloadPriceListPDF`/`downloadPriceListXLSX` (строки ~665, ~695).
- [ ] T019 [US2] В `src/AgencyTab.tsx`: передать `termMarkup` активного `activeGlobalTerm` (строки ~533-537) аргументом в `downloadAgencyPriceListPDF`/`downloadAgencyPriceListXLSX` (строки ~588, ~616).
- [ ] T020 [US2] В `src/documents.tsx` `PriceListPDF` + `downloadPriceListXLSX`: принять `markupPrice`, добавить в шапку строку «Условия: {paymentTerm}, наценка {formatPercent(markupPrice)}».
- [ ] T021 [US2] В `src/documents.tsx` `AgencyPriceListPDF` + `downloadAgencyPriceListXLSX`: принять `markupPrice`, добавить ту же строку шапки.
- [ ] T022 [US2] Экранная модалка прайса (Опт: `src/WholesaleTab.tsx`; Агент: `src/AgencyTab.tsx`): добавить в шапку модалки ту же строку «Условия: …, наценка X%» (Tailwind, без DOM-мутаций). Подряд — не трогать (без наценки).
- [ ] T023 [US2] `npm run test:golden`; `document-payload.snap` PriceList args (Опт/Агент) — diff = добавленный хвостовой аргумент `markupPrice`. Сверить значение с наценкой активного условия. Обновить осознанно, снять соответствующий frozen-комментарий.

**Checkpoint**: наценка раскрыта явно; база прайса без наценки + шапка = согласованы.

---

## Phase 5: Часть D — единое округление, скидка, подсветка (US4)

**Goal**: один money-форматтер (представление), скидка доля+`0.0%`, `resolveLossBg` + именованные ARGB.

**Independent Test**: `formatMoneyPlain` в shared + тест; PDF без `Math.round`; скидка везде доля+`0.0%`; один хелпер цвета.

- [ ] T024 [US4] В `src/shared.tsx` добавить `formatMoneyPlain(val)` = `Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(parseNum(val))` (число, округление до рубля, без символа). Экспортировать.
- [ ] T025 [P] [US4] В `tests/unit/shared.helpers.test.ts` добавить тест `formatMoneyPlain` (округление до рубля, разделители).
- [ ] T026 [US4] В `src/documents.tsx` заменить `formatNumStr(Math.round(x))` → `formatMoneyPlain(x)` и `formatMoneyPDF(Math.round(x))` → `formatMoneyPDF(x)` во всех денежных ячейках/итогах PDF (Спецификации Опт/Подряд/Агент; строки ~121,123,138,321,323,338,493,495,510). Убрать `Math.round` из кода. (Закрывает `rounding-only-in-pdf`.)
- [ ] T027 [US4] В `src/documents.tsx` `downloadPriceListXLSX` (~811,820): скидка `row.scoringDiscount*100` c `numFmt '0.0'` → класть долю `row.scoringDiscount` c `numFmt '0.0%'`. В PDF-прайсах `(x*100).toFixed(1)` → `formatPercent(x)` где встречается (`~260,~430,~574` и спецификации ~122,~320,~494). (Закрывает `discount-representation-pdf-vs-xlsx`.)
- [ ] T028 [US4] В `src/documents.tsx` добавить `resolveLossBg(calc): string` + именованные константы `LOSS_BG_MANUAL/PROMO/SCORING`, `LOSS_TEXT`; заменить инлайновую логику фона в трёх `download*InternalApprovalXLSX` (~918-920, ~1283, ~1611). Логику Опт(3 ветки)/Подряд-Агент(2) сохранить.
- [ ] T029 [US4] `npm test`; форматный юнит-тест зелёный. `document-payload` XLSX-скидка — внутри границы (не в снапшоте) — проверить глазами через открытие файла или доп. проверку; snapshot без сдвига значений.

**Checkpoint**: единое представление денег/скидки/цвета.

---

## Phase 6: Часть E — типизация границы, снятие `any` (US5)

**Goal**: `download*` типизированы; `no-explicit-any:error` на `documents.tsx`; `typecheck:strict`/`lint` зелёные.

**Independent Test**: удаление поля `*CalcResult` роняет `tsc` на `documents.tsx`; lint без `any`.

- [ ] T030 [US5] Объявить `WholesalePriceListRow` в `src/WholesaleTab.tsx`, `ContractPriceListRow` в `src/ContractTab.tsx`, `AgencyPriceListRow` в `src/AgencyTab.tsx` (§2 data-model); типизировать возврат `priceListTable` useMemo каждой вкладки.
- [ ] T031 [US5] Объявить `ScoringPivot`/`ScoringPivotRow`/`ScoringPivotColumn` и `*InternalApprovalPayload` (общие — в `src/shared.tsx`; или рядом с вкладкой при вкладко-специфичности); `PromoPriceRow` для scoring-промо.
- [ ] T032 [US5] В `src/documents.tsx` заменить `any` в сигнатурах всех `download*`/PDF-компонентов на именованные типы (contracts/document-boundary.md); импортировать типы из вкладок/shared.
- [ ] T033 [US5] Снять file-level `/* eslint ... no-explicit-any: off */` (или baseline-override) с `documents.tsx`; в flat-конфиге eslint включить `@typescript-eslint/no-explicit-any: error` для `documents.tsx` (снять baseline из `docs/testing-baseline.md`-списка). Обновить `docs/testing-baseline.md` (пункт про no-explicit-any).
- [ ] T034 [US5] Устранить всё, что вскрыла типизация: недостающие реально используемые поля добавить в `*CalcResult` (часть A, не расширять `any`). `npm run typecheck:strict && npm run lint` — зелёные.

**Checkpoint**: граница без `any`; дрейф поля = ошибка компиляции.

---

## Phase 7: Часть F — импорт через `buildRowKey` + лог (US6)

**Goal**: матчер импорта использует `buildRowKey`; несопоставленный ключ логируется; пустой result → тихий 0.

**Independent Test**: round-trip шаблон↔импорт; несовпадение → `console.warn` с ключом; поведение пустого result без изменений.

- [ ] T035 [P] [US6] В `src/WholesaleTab.tsx` `handleFileUpload` (~770): заменить ручной `` `${metal} ${purity}_${group}` `` на `buildRowKey(`${metal} ${purity}`, group)`; при notFound `console.warn` с ключом.
- [ ] T036 [P] [US6] В `src/ContractTab.tsx` `handleFileUpload` (~677): то же (`buildRowKey` + лог ключа).
- [ ] T037 [P] [US6] В `src/AgencyTab.tsx` `handleFileUpload` (~694): то же (`buildRowKey` + лог ключа).
- [ ] T038 [US6] Подтвердить: `extractNumberFromCell` (`calc.ts`) для пустого `result` возвращает 0 (решение №4) — не менять; шаблонный `row.metal.split(' ')` в `documents.tsx` — обратная операция ключа, оставить. `npm test` зелёный.

**Checkpoint**: импорт устойчив, диагностируем; решение №4 сохранено.

---

## Phase 8: Polish & гейты перед MR

- [ ] T039 Финальный `npm run typecheck:strict && npm run lint && npm test` — всё зелёное.
- [ ] T040 Ревью ВСЕХ изменённых golden-снапшотов: несвязанные — байт-в-байт; целевые — задокументированы в трассе; frozen-комментарии Фазы 1 в `document-payload.test.tsx` сняты/обновлены (ссылка → Фаза 4, фича 010).
- [ ] T041 Прогнать quickstart.md проверки (grep-инварианты INV-1..INV-5 из data-model.md).
- [ ] T042 `/speckit-analyze` — согласованность spec↔plan↔tasks.
- [ ] T043 `/speckit-verify` (formula-verifier, Opus) — «документ == экран» по каждому REQ-4.x; трасса REQ→код→проверка.
- [ ] T044 `/speckit-review` (code-reviewer, Opus) — стек, presentation-only, no-any, отсутствие DOM-мутаций.
- [ ] T045 Обновить статус Фазы 4 в `docs/refactoring-roadmap.md` (◀ ТЕКУЩАЯ → ✅ ЗАКРЫТА) по завершении.

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → нет зависимостей.
- **Phase 2 (Часть A)** — БЛОКИРУЕТ Phase 3/4/6 (документы читают поля; типы ссылаются на поля).
- **Phase 3 (B)** зависит от A. **Phase 4 (C)** зависит от A (+частично B: базу прайса уже свели).
- **Phase 5 (D)** — почти независима (форматтеры); можно параллельно с C, но после B (общие правки documents.tsx — избегать конфликтов файла).
- **Phase 6 (E)** — последней из кодовых: типизация ловит рассинхроны, оставленные A–D; зависит от A (типы полей) и от финальных сигнатур C (markupPrice).
- **Phase 7 (F)** — независима (импорт), можно в любой момент после A.
- **Phase 8 (гейты)** — после всех кодовых частей.

### Порядок под-коммитов (по частям)

A → B → C → D → E → F, коммит на часть; golden обновляется в конце каждой части с ревью diff.

### Parallel Opportunities

- T010, T025, T035–T037 помечены [P] (разные файлы/тесты).
- documents.tsx — общий файл для B/C/D/E: эти правки НЕ параллелить между собой (конфликт файла); вести последовательно.

---

## Implementation Strategy

1. **Часть A (Foundational)** — единый источник; STOP-проверка golden «+ключи». Это ядро — без него B/C/E не имеют смысла.
2. **B → C** — свести документы к форматированию + раскрыть наценку (клиентский вывод согласован). Это «MVP» фазы (US1+US2+US3).
3. **D** — косметика представления (округление/скидка/цвет).
4. **E** — заморозить границу типами (ловит будущий дрейф).
5. **F** — устойчивость импорта.
6. **Гейты** — analyze/verify/review + осознанный golden.

Каждая часть — отдельный под-коммит в форк `origin/main`; в upstream не уходит (релиз позже).
