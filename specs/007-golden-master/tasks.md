# Tasks: Фаза 1 — заморозка поведения расчёта (golden-master)

**Feature**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Источник REQ**: [docs/phase-1-task-spec.md](../../docs/phase-1-task-spec.md)

Тесты — это и есть предмет реализации (характеристические/golden), отдельной фазы «Tests» внутри
историй нет. `src/**` не редактируется ни одной задачей ниже (кроме T016 — временная проверка хука,
с обязательным откатом).

## Phase 1: Setup

- [x] T001 [P] `package.json` — добавить devDependencies `@testing-library/react`,
  `@testing-library/jest-dom`, `jsdom`; убрать `--passWithNoTests` из скрипта `test` (было
  `vitest run --passWithNoTests`, стало `vitest run`); добавить скрипт `"test:golden": "vitest run tests/golden"`.
- [x] T002 [P] `vite.config.ts` — заменить импорт `defineConfig` с `'vite'` на `'vitest/config'`;
  добавить `test: { environment: 'jsdom', setupFiles: ['./tests/setup.ts'], css: false, globals: false }`.

## Phase 2: Foundational (Blocking Prerequisites)

**⚠️ Ни одна из историй (Phase 3+) не начинается без этой фазы.**

- [x] T003 [P] `tests/helpers/seedApiStore.ts` — экспортировать `seedApiStore(fixture)`: взять
  `fixture.state`, собрать `{export, terms, scoring, const, metal}` (ровно поля `ApiDataSnapshot`,
  `src/shared.tsx:141-147`), отбросить `isError`/`isLoading`, вызвать
  `useApiStore.getState().setApiData(snapshot)` (`src/shared.tsx:1157`); вернуть собранный `snapshot`.
- [x] T004 [P] `tests/helpers/resetStores.ts` — сразу после импорта `useApiStore`/`useWholesaleStore`/
  `useContractStore`/`useAgencyStore` снять `getState()` каждого как `initial*`; экспортировать
  `resetStores()`, вызывающую `store.setState(initial, true)` (replace, не merge) для всех четырёх.
- [x] T005 `tests/setup.ts` (зависит от T004) — `import '@testing-library/jest-dom/vitest'`;
  `afterEach(() => { cleanup(); resetStores(); localStorage.clear(); })` (из `@testing-library/react`
  + `tests/helpers/resetStores.ts`); если `globalThis.ResizeObserver` не определён — зарегистрировать
  стаб-класс с no-op `observe`/`unobserve`/`disconnect` (`@tanstack/react-virtual` требует его при
  монтировании таблицы, `jsdom` не даёт).
- [x] T006 `tests/helpers/scenarios.ts` (зависит от T003) — ПЕРЕД написанием: `grep -n "buildRowKey"
  src/shared.tsx` — зафиксировать точную формулу id строки. Загрузить
  `tests/fixtures/api-snapshot-2026-07-13.json`, вызвать `seedApiStore(fixture)`. Экспортировать 3
  функции — `buildWholesaleScenario()`, `buildContractScenario()`, `buildAgencyScenario()` — каждая:
  (а) выбирает ≥3 реальных строки из `fixture.state.export.parsed` (Металл=«Золото», Проба=«585»,
  разные `АналитическаяГруппа`/`ГруппаРарус`, присутствующие в `fixture.state.scoring.parsed` — т.е.
  скоринг реально сработает не нулём) по мотивам структуры сценария из
  [docs/test-scenarios.md](../../docs/test-scenarios.md) (S1 для Wholesale-без-акции, S2-акция —
  отдельная опция параметра, S3 для Contract, S4 для Agency); (б) вызывает
  `set{Row,ContractRow,AgencyRow}Input(id, {...})` с массой/условиями по сценарию; (в) при
  необходимости — глобальные сеттеры вкладки (группировка/металл/условие/акция вкл-выкл; найти точные
  имена сеттеров в `useWholesaleStore`/`useContractStore`/`useAgencyStore` рядом с `setRowInput`,
  `src/shared.tsx` ~1290-1340/1490-1560/1730-1800); возвращает `{ rowIds: string[] }`. Числа из
  `test-scenarios.md` — ориентир структуры, НЕ обязательство побитового совпадения (`research.md` D13).

**Checkpoint**: `npm run typecheck:strict` зелёный на новых файлах `tests/helpers/*` и `tests/setup.ts`
(тестов ещё нет — это нормально на этом чекпоинте).

---

## Phase 3: User Story 1 — тест-инфраструктура и юнит-тесты хелперов (Priority: P1) 🎯 MVP-часть 1

**Goal**: `npm test` исполняет реальные тесты; чистые хелперы `shared.tsx` покрыты, включая инвариант
единиц процентов.
**Independent Test**: `npx vitest run tests/unit` — зелёно, без обращения к сети/рендеру React.

- [x] T007 [P] [US1] `tests/unit/shared.helpers.test.ts` — табличные (`it.each`) тесты на `parseNum`,
  `parsePercent`, `parseUserInputPercent`, `parseRuDate`, `isNotZeroGroup`, `formatMoney`,
  `formatNumStr`, `formatPercent`, `formatScoringValue`, `extractValuesMatrix`, `parseKeyedTable`
  (все — `src/shared.tsx`, точные строки объявления — см. `research.md`/`data-model.md`); ≥3 краевых
  кейса на каждую (пустая строка, `0`, отрицательное, `NaN`-строка, где применимо). Отдельный кейс,
  явно озаглавленный в тесте как «инвариант единиц процентов»:
  `expect(parsePercent('25%')).toBe(parsePercent('0.25'))` и оба `=== 0.25` — с комментарием, что
  голое `'25'` по контракту данных не встречается (решение №5, не код-гард).
- [x] T008 [P] [US1] `tests/unit/apiSnapshot.equivalence.test.ts` — загрузить фикстуру, вызвать
  `buildApiSnapshotFromRawMatrices(fixture.state.export.raw, .terms.raw, .scoring.raw, .const.raw,
  .metal.raw)` (`src/shared.tsx:307-324`) и сравнить `toEqual` с `{export: fixture.state.export, ...}`
  (собранным как в T003) — закрывает REQ-1.3 (сверка `.parsed` vs `.raw`-путь).

**Checkpoint**: `npm test` реально запускает и проходит тесты (не `--passWithNoTests`-заглушка).

---

## Phase 4: User Story 2 — golden `dealCalculations` по вкладке со скорингом (Priority: P1) 🎯 MVP-часть 2

**Goal**: ≥1 golden-снапшот на каждую из трёх вкладок с активным многострочным скорингом.
**Independent Test**: `npx vitest run tests/golden/wholesale.dealCalculations.test.tsx` (и анал. для
contract/agency) — рендерит вкладку, снимает снапшот строк+борда, воспроизводимо при повторном прогоне.

Во всех трёх задачах: замокать `vi.mock('../../src/documents', () => ({ ...все именованные экспорты,
которые импортирует ЭТА вкладка, как vi.fn(async () => undefined) }))` — список экспортов см.
`data-model.md`/`research.md` D8 (частичный мок ломает немоканые импорты). Рендер —
`render(<WholesaleTab />)` (и анал.) без обёрток (нет `React.Context` в `src/`). Перед рендером —
`buildWholesaleScenario()` (и анал. из T006). После рендера — кликнуть кнопку «Экспорт PDF»/
«Экспорт XLSX» (тип «Calculator»/спецификация) и `await` завершение хендлера (`act`/`waitFor`), снять
`toMatchSnapshot()` с `Array.from(mockedDownloadSpecificationPDF.mock.calls[0][0].entries())` +
`totalMetrics`. Плюс DOM-проверка через `screen.getByText(...)` по маркерам `SummaryBoard`
(«Товарооборот», «Валовая маржа», «Чистая маржа», `src/shared.tsx:889/905/920`) и
`PaymentScheduleWidget` («Порядок расчетов», `:958`).

- [x] T009 [P] [US2] `tests/golden/wholesale.dealCalculations.test.tsx` (зависит от T006) — сценарий
  S1 (группировка Аналитическая, без акции, скидки скоринговые) + отдельный `it` на сценарий S2
  (акция вкл — характеризует ветку `isPromoApplied`, отдельный вызов `buildWholesaleScenario({promo:
  true})` либо ручная установка акции через стор — уточнить сеттер акции при реализации).
- [x] T010 [P] [US2] `tests/golden/contract.dealCalculations.test.tsx` (зависит от T006) — сценарий S3
  («Маржа с Ме» вкл, скоринг 5%). Комментарий-ссылка на `contract-virtual-nds-divergence`
  (`ContractTab.tsx:543` — если сценарий естественно затрагивает virtual-выручку totalMetrics).
- [x] T011 [P] [US2] `tests/golden/agency.dealCalculations.test.tsx` (зависит от T006) — сценарий S4
  (ручная цена золота, потери 5.5%, скоринг 10%). Комментарий-ссылка на `safeloss-one-sided-clamp`
  (`AgencyTab.tsx:494,600` — сценарий с потерями естественно проходит через этот клэмп).

**Checkpoint**: `npm run test:golden` зелёный для этих трёх файлов; `.snap` закоммичены.

---

## Phase 5: User Story 3 — golden обратной маржи (Priority: P2)

**Goal**: `manualDiscount` по строкам зафиксирован при `applyMassAction('margin'|'price', target)` на
`target ∈ {0, 0.99}`.
**Independent Test**: `npx vitest run tests/golden/reverse-margin.test.tsx`.

- [x] T012 [US3] `tests/golden/reverse-margin.test.tsx` (зависит от T006). Рендерить вкладку (нужен
  реальный `dealCalculations` из компонента — обратные формулы читают его из замыкания, см.
  `research.md` D5/D6), задать `massActionType`/`massActionValue` через
  `use*Store.getState().setMassActionType(...)`/`setMassActionValue(...)`, затем триггернуть тот же
  путь, что кнопка «Применить» массового действия в сайдбаре (найти точный `onClick`/текст кнопки
  рядом с `WholesaleTab.tsx:1390-1400`, `AgencyTab.tsx` анал. — кликнуть через `userEvent`; если
  кнопка недостижима в jsdom — допустимо вызвать `applyMassAction(visibleRowIds, dealCalculations,
  constData)` напрямую, но `dealCalculations`/`visibleRowIds` должны быть получены из ЭТОГО же
  рендера, не сконструированы вручную — задокументировать приём в тесте).
  - `describe('Wholesale')`: `target=0` для `'margin'` И для `'price'` — снять снапшот `rowInputs`
    ДО и ПОСЛЕ вызова, явно assert'нуть их равенство (характеризует no-op-guard `shared.tsx:1381-1382`
    — комментарий-ссылка в тесте, НЕ «баг», это текущее поведение). `target=0.99` для `'margin'` —
    обычный путь вычисления (граница внутреннего `Math.min(target, 0.99)`, `shared.tsx:1401`).
  - `describe('Agency')`: то же (`target=0` no-op — `shared.tsx:1837-1838`; `target=0.99` —
    `shared.tsx:1856`) + отдельный `it`: временно занулить/убрать `'НДС Россия'` из `constData`,
    передаваемого в сценарий (или замокать `useApiStore` на этот `it` без ключа), вызвать
    `'margin'`/`'price'` при `target=0.99` — снять снапшот с `NaN`/`Infinity`-строкой в
    `manualDiscount`, комментарий-ссылка на `agency-nds-no-fallback` (`shared.tsx:1858,1861`).

**Checkpoint**: снапшот `reverse-margin.test.tsx` зафиксирован; no-op-guard и NDS-баг видны в diff
снапшота с комментарием, не «исправлены».

---

## Phase 6: User Story 4 — golden payload документа (Priority: P2)

**Goal**: аргументы `download*`, отвечающие за прайс-лист и внутреннее согласование, зафиксированы;
известные расхождения «документ ≠ экран» задокументированы.
**Independent Test**: `npx vitest run tests/golden/document-payload.test.tsx`.

- [x] T013 [US4] `tests/golden/document-payload.test.tsx` (зависит от T006). Для каждой из трёх вкладок
  (`describe('Wholesale'|'Contract'|'Agency')`, свой `buildXScenario()` + свой полный `vi.mock` набора
  экспортов этой вкладки, как в Phase 4):
  - Триггернуть экспорт PriceList (PDF и XLSX) — снять `toMatchSnapshot()` аргументов ОБОИХ вызовов;
    добавить исполняемую проверку `expect(downloadPriceListPDF.mock.calls[0]).toEqual(
    downloadPriceListXLSX.mock.calls[0])` (доказывает: входные данные у PDF и XLSX идентичны — если
    итоговые числа в документах разойдутся, то ТОЛЬКО из-за внутреннего пересчёта в `documents.tsx`,
    не из-за разных входов). Рядом — комментарий: `// ИЗВЕСТНЫЙ БАГ pricelist-base-price-pdf-vs-screen-xlsx
    (architecture-review.md, documents.tsx:254 vs 810): PDF domножает avgPrice на (1+markupPrice)
    ВНУТРИ documents.tsx — эта проверка выше подтверждает, что на входе (здесь) данных ОДИНАКОВЫ;
    расхождение НЕ воспроизводится этим тестом (documents.tsx замокан целиком, react-pdf/exceljs не
    выполняются) — Фаза 4 обязана свести оба пути и обновить это примечание.` Аналогично одной строкой
    — `rounding-only-in-pdf`, `discount-representation-pdf-vs-xlsx`.
  - Триггернуть экспорт InternalApproval (XLSX) — снять `toMatchSnapshot()` объекта-аргумента
    (`{rows, client, metrics, dominantTerm, delivery}`); комментарий-ссылка на
    `doc-recomputes-base-sum-work` (`documents.tsx:114,314,485,1040,1402`) — зафиксировать, что
    `CalcResult` пока не содержит `baseSum`/`basePriceDisplay` явно (это добавляет Фаза 4).

**Checkpoint**: снапшоты payload'а закоммичены; каждое известное расхождение из
`docs/phase-1-task-spec.md` снабжено комментарием-ссылкой в этом файле или в Phase 4/5 файлах.

---

## Phase 7: User Story 5 — golden краевых случаев (Priority: P3)

**Goal**: нулевая и отрицательная (наценка) маржа зафиксированы хотя бы на одной вкладке.
**Independent Test**: `npx vitest run tests/golden/edge-cases.test.tsx`.

- [x] T014 [US5] `tests/golden/edge-cases.test.tsx` (зависит от T006) — на вкладке Wholesale:
  (а) выставить `manualDiscount` строки через `setRowInput` так, чтобы валовая маржа строки ≈ 0 (подбор
  вручную относительно `cost`/`sum`); (б) выставить `manualDiscount` ОТРИЦАТЕЛЬНЫЙ строкой (например
  `'-10'` — наценка 10% по решению №1, `docs/architecture-review.md` §3 п.1) — снять снапшот обеих
  строк (борд + строка), без искусственной правки клэмпа. Комментарий: полный сценарий смены метки
  допуска маржинальности (НОРМАТИВНАЯ/ЦЕЛЕВАЯ/В ДОПУСКЕ) сознательно НЕ покрыт в Фазе 1 (см.
  `docs/test-scenarios.md`, раздел «Чем дополнить») — не молчаливый пропуск, а перенос.

---

## Phase 8: User Story 6 — авто-`typecheck:strict` хук (Priority: P2)

**Goal**: `PostToolUse`-хук активен и не шумит; ловит намеренную ошибку.
**Independent Test**: правка `src/` с типо-ошибкой → хук сообщает ошибку; без ошибки — тихо проходит.

- [x] T015 [US6] `.claude/settings.json` (зависит от T001 — нужен реальный `test:golden`) — добавить
  секцию `PostToolUse` (matcher `Edit|Write`) с двумя командами из `docs/testing-baseline.md:50-59`:
  `node .claude/hooks/posttool-check.mjs "(^|/)src/" "npm run -s typecheck:strict"` и
  `node .claude/hooks/posttool-check.mjs "(^|/)src/.*(shared|WholesaleTab|ContractTab|AgencyTab|documents)"
  "npm run -s test:golden"`.
- [x] T016 [US6] Верификация (после T009–T014, чтобы `test:golden` было на чём шуметь): внести
  ВРЕМЕННУЮ типовую ошибку в любой файл `src/` (например, несовместимое присвоение), выполнить
  Edit-операцию (триггер хука), убедиться, что хук поймал ошибку через `typecheck:strict`; сразу
  откатить правку (`git checkout -- <файл>` или обратный `Edit`) — **`src/` должен остаться
  бит-в-бит как до T016**. Затем сделать безопасную (без ошибок) правку `src/` (например, пробел) и
  откатить — убедиться, что хук проходит МОЛЧА (не шумит на зелёном коде).

---

## Phase 9: Polish & верификация

- [x] T017 [P] Обновить `docs/testing-baseline.md` — `test:golden` теперь реальная команда (не «нет»);
  раздел golden-master — статус «заведён» + перечислить покрытые файлы; статус хука `posttool-check` —
  «активирован» (было «скопирован, но не подключён»).
- [x] T018 Обновить `docs/refactoring-roadmap.md` — строка Фазы 1: `◀ ТЕКУЩАЯ` → `✅ ЗАКРЫТА (дата,
  feat 007 — commit(s), code-review PASS)`, по образцу строки Фазы 0.
- [x] T019 Финальный прогон в корне репо: `npm test` (дважды подряд — сверить идентичность вывода,
  детерминизм), `npm run typecheck:strict`, `npm run lint`, `npm run build` — все зелёные.

## Dependencies

- Setup (T001–T002) → Foundational (T003–T006) → все истории.
- T004 → T005 (setup.ts импортирует resetStores). T003 → T006 (scenarios.ts использует seedApiStore).
- US1 (T007–T008) не зависит от T006 (юнит-тесты хелперов не рендерят компоненты и не трогают сторы).
- US2 (T009–T011), US3 (T012), US4 (T013), US5 (T014) — все зависят только от T006, между собой
  независимы (разные файлы, разные `describe`).
- US6 (T015) зависит от T001; T016 — после T009–T014 (нужен реальный `test:golden`-триггер для
  осмысленной верификации, хотя сам хук можно включить раньше).
- Phase 9 (T017–T019) — после всех историй.

## Parallel opportunities

- T001, T002 — разные файлы, [P].
- T003, T004 — разные файлы, [P] (T005/T006 их дожидаются).
- T007, T008 — разные файлы, [P].
- T009, T010, T011 — разные файлы и вкладки, [P].
- T012, T013, T014 — разные файлы, [P] относительно друг друга (каждый по отдельности зависит только от T006).

## MVP

Phase 3 (US1) + Phase 4 (US2) = минимальный golden-master: реальный раннер, покрытые хелперы, ≥1
характеристический снапшот расчёта со скорингом на каждую вкладку. US3–US6 — обязательная часть DoD
этой фичи (не «стретч»), но каждая доставляется и проверяется независимым инкрементом после MVP.
