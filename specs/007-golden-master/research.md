# Research: Фаза 1 — golden-master

Технические решения тестового контура. Источники — [docs/phase-1-task-spec.md](../../docs/phase-1-task-spec.md),
[docs/architecture-review.md](../../docs/architecture-review.md), разведка `explorer`-агента (карта
`useApiStore`/вкладок/`documents.tsx`) + точечная проверка кода и фикстуры в этой сессии. NEEDS
CLARIFICATION нет — все открытые вопросы закрыты ниже.

## D1 — Раннер и окружение

**Decision**: `vite.config.ts` — заменить импорт `defineConfig` с `'vite'` на `'vitest/config'`
(типизированный супerset, без отдельного `vitest.config.ts`) и добавить блок:
```ts
test: {
  environment: 'jsdom',
  setupFiles: ['./tests/setup.ts'],
  css: false,
  globals: false,
}
```
`globals: false` — явные импорты `describe/it/expect/vi/beforeEach/afterEach` из `'vitest'` в каждом
файле (единообразно со strict-стилем проекта; не требует правки `eslint.config.js` под новые глобалы).
DevDeps: `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`. `package.json`: `test` —
убрать `--passWithNoTests` (теперь тесты есть реально, флаг маскировал бы будущий случай «все тесты
удалены»); добавить `test:golden` = `vitest run tests/golden`.

**Rationale**: официальный паттерн vitest+vite (один конфиг); `jsdom` — единственный вариант, где
`@testing-library/react` может смонтировать вкладку (нужны DOM-события для клика по кнопке экспорта).

**Alternatives**: отдельный `vitest.config.ts` — отклонён (лишний файл, `vite.config.ts` и так мал).

## D2 — Засев `useApiStore` из фикстуры

**Decision**: `tests/helpers/seedApiStore.ts` берёт `fixture.state`, строит
`{export, terms, scoring, const, metal}` (ровно поля `ApiDataSnapshot`, `shared.tsx:141-147`) и
вызывает `useApiStore.getState().setApiData(snapshot)` — официальное действие стора
(`shared.tsx:1157`), а не сырой `setState`. Поля `isError`/`isLoading` фикстуры (подтверждено:
фикстура реально содержит `isLoading` — легаси-поле, в текущем `ApiStoreState` его нет,
`shared.tsx` grep 0 совпадений) — отбрасываются, не передаются в `setApiData`.

**Rationale**: `setApiData` — путь, которым в реальном приложении данные попадают в стор после fetch;
использование того же пути в тесте не создаёт альтернативную, потенциально нерепрезентативную
инициализацию.

**Проверено (эта сессия)**: `node -e` дамп фикстуры — `export.parsed.length=435`,
`scoring.parsed.length=54`, `terms.parsed.length=5`, `metal.parsed.length=18` (даты `metal` —
`"13.01.2026"` и др., НЕ текущая дата) — совпадает с `phase-1-task-spec.md` построчно. Секретов нет
(только табличные данные прайса/скоринга/констант).

## D3 — Эквивалентность `.parsed` и `buildApiSnapshotFromRawMatrices(.raw)`

**Decision**: юнит-тест в `tests/unit/shared.helpers.test.ts`: вызвать
`buildApiSnapshotFromRawMatrices(fixture.state.export.raw, .terms.raw, .scoring.raw, .const.raw, .metal.raw)`
(сигнатура подтверждена — `shared.tsx:307-324`, экспортирована) и сравнить `toEqual` с объектом,
собранным из `.parsed`-полей фикстуры (см. D2). Покрывает REQ-1.3 (сверка путей) и часть REQ-1.2
(характеризует сам `buildApiSnapshotFromRawMatrices` на реальных данных, не только вручную
собранных краевых строках).

**Rationale**: прямое требование task-spec п.3; заодно самый дешёвый способ проверить, что фикстура
внутренне консистентна (raw↔parsed не разошлись).

## D4 — Изоляция состояния между тестами

**Finding**: `useApiStore` и все три deal-стора (`useWholesaleStore`/`useContractStore`/
`useAgencyStore`) созданы через `create()` + `persist(...)` (без `immer`) — обычные zustand-синглтоны
на уровне модуля, `persist` реально пишет в `window.localStorage`, который в `jsdom` — настоящий,
живой на всё время жизни тест-файла (не сбрасывается между `it(...)` автоматически).

**Decision**: `tests/helpers/resetStores.ts` — снимает `getState()` каждого стора сразу после
импорта модуля (это исходное/дефолтное состояние) и экспортирует `resetStores()`, вызываемый в
`afterEach` (`tests/setup.ts`): `store.setState(initialSnapshot, true)` (replace, не merge) для
каждого из 4 сторов + `localStorage.clear()`.

**Rationale**: без ресета `rowInputs`/`massActionType`/`past-future`-история одного теста утекают в
следующий → нарушение REQ детерминизма (повторный `npm test` или смена порядка тестов внутри файла
дал бы другой результат). Это техническая гигиена тестового контура, не изменение `src/`.

## D5 — Засев `rowInputs` и запуск сценария без UI-ввода

**Decision**: входы задаются прямыми вызовами действий стора, а не `userEvent.type()` по инпутам
таблицы: `useWholesaleStore.getState().setRowInput(id, input)` (`shared.tsx:1340`),
`useContractStore.getState().setContractRowInput(...)` (`shared.tsx:1556`),
`useAgencyStore.getState().setAgencyRowInput(...)` (`shared.tsx:1796`). Компоненты вкладок принимают
0 props (`WholesaleTab`/`ContractTab`/`AgencyTab` — `memo(function ... () {...})`, без аргументов) и
рендерятся `render(<WholesaleTab />)` изолированно (в `src/` нет `React.createContext`, обёртки не
нужны — подтверждено grepом).

**Rationale**: виртуализированная таблица не даёт надёжных строк-инпутов в jsdom (нет layout); прямой
вызов стора — то же самое состояние, которое таблица создала бы через `onChange`, но без хрупкости
рендера конкретной ячейки.

## D6 — Обратная маржа: `target=0` — управляемый no-op, не «нулевая скидка»

**Finding** (важно, меняет наивную трактовку REQ-1.5): во всех трёх редьюсерах `applyMassAction`
первая строка — `const val = parseNum(state.massActionValue); if (val === 0 &&
state.massActionType !== 'discount') return state;` (Wholesale `shared.tsx:1381-1382`, Contract
`:1596-1597`, Agency `:1837-1838`). Для типов `'margin'`/`'price'` значение `target=0` **не
вычисляет** скидку, дающую нулевую маржу — весь редьюсер выходит немедленно, `rowInputs`
(и `past/future`-история) не меняются вовсе.

**Decision**: сценарий `target=0` в `tests/golden/reverse-margin.test.tsx` явно задаёт известный
`manualDiscount` ДО вызова `applyMassAction('margin'|'price', 0)`, затем снимает снапшот и
подтверждает, что `rowInputs` **не изменились** (характеризуем сам no-op-guard, ссылка на
`shared.tsx:1381` в комментарии теста). Сценарий `target=0.99` — обычный путь вычисления (для
`'margin'` это ещё и верхняя граница внутреннего клэмпа `Math.min(target, 0.99)`,
`shared.tsx:1401/1616/1856` — тестируем ровно на границе, а не выше неё, как буквально указано в
task-spec).

**Также зафиксировать здесь**: Agency-ветка `'margin'`/`'price'` делит на
`parseNum(constData['НДС Россия'])` **без фолбэка** `|| 1.2` (`shared.tsx:1858,1861` — id находки
`agency-nds-no-fallback`). Сценарий с пустым/нулевым НДС в `constData` подаётся в тот же файл теста;
ожидаемый снапшот — `NaN`/`Infinity`-строка в `manualDiscount`, зафиксированная как факт с
комментарием-ссылкой, не «чинится».

**Rationale**: golden замораживает ФАКТИЧЕСКОЕ поведение кода; тест, который ожидал бы «вычисленную
нулевую маржу» при `target=0`, был бы тестом воображаемого, а не текущего кода — провалился бы при
первом запуске и ввёл бы в заблуждение при рефакторинге (выглядел бы как «регрессия», хотя на самом
деле сам тест был бы неверным).

## D7 — Как прочитать числа по строкам без скрапинга виртуализированной таблицы

**Decision**: один и тот же рендер+клик по кнопке экспорта закрывает сразу REQ-1.4 (числа
`dealCalculations` по строкам) и REQ-1.6 (payload документа): перехваченные аргументы
`downloadSpecificationPDF/XLSX(groupedByMetal, clientName, clientInn, totalMetrics)` содержат
`groupedByMetal: Map<string, Row[]>`, где у каждой строки `.calc = dealCalculations[r.id]` —
**точно те же посчитанные значения**, что видит пользователь в таблице (`WholesaleTab.tsx:960`;
аналогично Contract/Agency). Отдельного «доступа» к `dealCalculations` не существует и не нужен —
граница `documents.tsx` — единственная и достаточная точка наблюдения. Дополнительно —
`SummaryBoard`/`PaymentScheduleWidget` (`shared.tsx:878,944` — отдельные компоненты, не инлайн)
рендерятся как обычный DOM, читаются через текстовые маркеры (`"Товарооборот"`, `"Валовая маржа"`,
`"Чистая маржа"`, `shared.tsx:889/905/920`) — это даёт независимую (от мока `documents.tsx`) сверку
сводного борда.

**Rationale**: не плодить два разных механизма извлечения одних и тех же чисел; `Map` перед
`toMatchSnapshot()` конвертируется в `Array.from(map.entries())` (сериализуемо, читаемый git-дифф).

## D8 — Мок `documents.tsx`: полный список экспортов на вкладку (частичный мок ломает импорт)

**Decision**: `vi.mock('../../src/documents', () => ({ ...полный набор используемых вкладкой
именованных экспортов как vi.fn(async () => undefined) }))`. Частичный мок недопустим — каждая
вкладка импортирует фиксированный набор `download*` (`WholesaleTab.tsx:65-74` — 8 функций;
аналогично Contract/Agency), и любой не включённый в мок импорт станет `undefined`, вызов упадёт.
Списки по вкладке (имена подтверждены grep'ом `documents.tsx`):
- Wholesale (8): `downloadSpecificationPDF/XLSX`, `downloadScoringPDF/XLSX`, `downloadPriceListPDF/XLSX`,
  `downloadInternalApprovalXLSX`, `downloadImportTemplateXLSX`.
- Contract (8): те же роли с префиксом `downloadContract*`.
- Agency (6, без Scoring — у Agency нет модалки скоринга): `downloadAgency*` — `Specification`/`PriceList`
  (PDF+XLSX), `InternalApprovalXLSX`, `ImportTemplateXLSX`.

Все объявлены `async` (`documents.tsx`) → мок должен возвращать `Promise` (`vi.fn(async () => {})`),
иначе `await downloadX(...)` в хендлерах вкладки (`WholesaleTab.tsx:962` и др.) получит не-промис
(не критично для `await`, но несогласованно с реальным контрактом — делаем честно).

**Snapshot-охват в MVP Фазы 1** (не все 22 функции — осознанно ограничено, см. ниже «что не покрыто»):
для каждой вкладки — аргументы `Specification{PDF|XLSX}` (богатейший контракт: `groupedData`+`totals`)
и `InternalApprovalXLSX` (единственная с одним объектом-аргументом: `rows`+`client`+`metrics`+
`dominantTerm`+`delivery` — самый полный слепок «что вкладка думает о сделке»), плюс `PriceList{PDF|XLSX}`
(именно там живут известные баги `pricelist-base-price-pdf-vs-screen-xlsx`/`rounding-only-in-pdf`).
`Scoring*` и `ImportTemplateXLSX` — **не покрыты снапшотом** в Фазе 1 (задокументированный пропуск,
не молчаливый: `Scoring*` дублирует те же данные, что уже видны в `priceListTable`/`scoringPivot`
характеризации; `ImportTemplateXLSX` вызывается не-awaited fire-and-forget в самой вкладке
(`WholesaleTab.tsx:1506` и анал.) — тест на него требует отдельного `waitFor`, ниже приоритета).

**Rationale**: полное покрытие всех 22 функций на 3 вкладки — избыточно для Фазы 1 (task-spec просит
«снапшот payload'а», не «снапшот каждого экспорта»); выбранные функции покрывают самый богатый и
самый рискованный (известные баги) контракт.

## D9 — Известное ограничение: PDF-наценка невидима в снапшоте аргументов

**Finding**: расхождение `pricelist-base-price-pdf-vs-screen-xlsx` (документы.tsx: PDF-ветка
домножает `avgPrice*(1+markupPrice)`, XLSX — сырой `avgPrice`) — находится **внутри** `documents.tsx`,
исполняется на ОДНИХ и тех же входных `data`, которые вкладка передаёт **одинаково** в
`downloadPriceListPDF(data, ...)` и `downloadPriceListXLSX(data, ...)` (оба вызова получают тот же
`priceListTable`, `WholesaleTab.tsx:967,997`). Значит снапшот АРГУМЕНТОВ (что и мокает весь модуль)
физически не может показать эту числовую разницу — она видна только если реально выполнить внутренний
код `documents.tsx`, а это запрещено ограничением («react-pdf/exceljs не рендерить в jsdom»).

**Decision**: расхождение фиксируется ТОЛЬКО текстовым комментарием в тесте (не в `.snap`-файле,
он авто-генерируется и не место для прозы): `// ИЗВЕСТНЫЙ БАГ pricelist-base-price-pdf-vs-screen-xlsx
(architecture-review.md, documents.tsx:254 vs 810): PDF domножает avgPrice на (1+markupPrice), экран/
XLSX — нет. НЕ воспроизводится этим тестом (documents.tsx замокан целиком) — снапшот ниже подтверждает
только то, что аргументы у PDF и XLSX идентичны на входе; расхождение возникает ПОСЛЕ этой границы.
Фаза 4 обязана свести оба пути к одному и обновить это примечание.` Аналогично для
`rounding-only-in-pdf`, `doc-recomputes-base-sum-work`.

**Rationale**: явное, задокументированное ограничение лучше, чем фиктивная уверенность, что снапшот
«поймает» баг, которого физически не видно на этой границе. Согласовано с допустимым отклонением
task-spec («если рендер слишком хрупкий — характеризовать на уровне стора, задокументировав приём»).

## D10 — Даты и детерминизм

**Finding**: `Date.now()` — 0 вхождений в `src/`. `new Date()` без аргументов — 18 вхождений, и
**все** — внутри `documents.tsx` (текст «дата формирования» / суффикс имени файла), т.е. только в
модуле, который golden-тесты **целиком мокают** (D8) → эти 18 вызовов вообще не выполняются в тестах
Фазы 1, `vi.setSystemTime()` не требуется. `new Date(...)` с явными числовыми аргументами — 2
вхождения, обе в `parseRuDate` (`shared.tsx:2058,2062`) — чистая функция от строки-аргумента
(`advanceDate`, значения листа `metal`), не от системных часов.

**Decision**: тестовый путь самого расчёта (не считая мока `documents.tsx`) не нуждается в фейковых
таймерах вовсе — только в явных строковых датах в сценарии (`advanceDate: '13.01.2026'` и т.п.,
соответствующих датам, реально присутствующим в `fixture.state.metal.parsed`).

## D11 — jsdom-полифиллы

**Decision**: `tests/setup.ts` регистрирует минимальный стаб `ResizeObserver`
(`observe`/`unobserve`/`disconnect` — no-op), если `globalThis.ResizeObserver` не определён.

**Rationale**: `@tanstack/react-virtual` (используется во всех трёх таблиц вкладок) читает
`ResizeObserver` при монтировании; `jsdom` его не реализует — без стаба монтирование вкладки упадёт
ещё до того, как тест доберётся до бизнес-логики. Виртуализация в тесте вернёт нулевые/дефолтные
размеры — не важно, т.к. строки таблицы не скрапятся (см. D7).

## D12 — Формат golden-снапшотов

**Decision**: файловые `toMatchSnapshot()` (не inline) — `.snap` рядом с тестом в `tests/golden/
__snapshots__/`, коммитятся в git. `Map` перед снапшотом — `Array.from(map.entries())`.

**Rationale**: файловые снапшоты дают чистый построчный git-diff при осознанном обновлении
(`vitest -u`) — то, что нужно для «изменение чисел обязано быть видимым в diff теста» (task-spec,
«Зачем это нужно»). Inline-снапшоты раздули бы сами тест-файлы и хуже видны в review.

## D13 — Соответствие сценариев `test-scenarios.md` и фактического вывода

**Decision**: числа S1–S4 в `docs/test-scenarios.md` — ориентир для выбора *структуры* сценария
(вкладка, группировка, металл, условие оплаты, вкл/выкл акции/скоринга), не обязательство побитового
совпадения со старым скриншотом. Golden-эталон = то, что **реально вычисляет текущий код** на входах
из зафиксированной фикстуры + явно заданных `rowInputs` — сравнение фиксирует воспроизводимость
(повторный прогон = тот же результат), не совпадение с историческим снимком (тот мог быть снят с
другого мгновенного состояния API, см. предупреждение в шапке `test-scenarios.md`).

**Проверено**: беглая проверка фикстуры показала совпадение по крайней мере одной цифры
(`scoring.parsed` — группа «2-я группа», `ДКП`, скидка `0.13` = 13.0%, как в S1) — фикстура и сценарии
взаимно согласованы, но точное построчное соответствие остальных групп не проверялось построчно и не
требуется этим решением.

**Rationale**: избегает нереалистичного объёма работы (реверс-инжиниринг, какая из 435 строк экспорта
соответствует каждой строке скриншота) без потери цели golden-master (регрессия бит-в-бит от текущего
поведения).

## D15 — `clearMocks: true` (найдено эмпирически при реализации)

**Finding**: `vi.mock('../../src/documents', () => ({...vi.fn()}))` создаёт моки ОДИН раз на файл;
без сброса `.mock.calls` копится между `it()`-блоками одного файла. Эмпирически поймано на первом же
golden-тесте (Wholesale S1/S2): второй сценарий читал `mock.calls[0]` — вызов из ПЕРВОГО сценария, не
своего (оба `it` в одном файле разделяют один и тот же `vi.fn()`).

**Decision**: `test.clearMocks: true` в `vite.config.ts` (глобально, не точечно в каждом файле) —
эквивалент `vi.clearAllMocks()` перед каждым тестом.

**Rationale**: без этого golden-снапшоты второго и последующих `it()` в файле молча ссылались бы на
данные первого — ложно-зелёный тест, который не поймал бы реальную регрессию.

## D16 — Сужение больших снапшотов (найдено эмпирически при реализации)

**Finding**: `priceListTable` — это ПОЛНЫЙ прайс-каталог (34–141 строка в зависимости от вкладки, не
только 4 строки сценария), `InternalApproval`-payload несёт `rawRows` (сырые строки фикстуры по 24
колонки) внутри каждой строки. Нетронутые снапшоты доходили до ~2000–3900 строк на файл — нечитаемый
git-diff, что прямо противоречит цели D12 («чистый git-diff»).

**Decision**: `tests/golden/document-payload.test.tsx` — `summarizePriceListArgs()` сужает `data` до
`{totalRowCount, matchedRowCount, sample: первые 5 строк из SCORING_GROUPS}`; `summarizeInternalApproval()`
убирает `rawRows` из каждой строки (`stripRawRows`). Полное равенство PDF↔XLSX (`toEqual`) проверяется
на НЕсуженных данных — сужение влияет только на то, что печатается в `.snap`, не на проверку.

**Rationale**: сам расчёт не обрезан (полный `data.length` фиксируется в снапшоте как `totalRowCount`,
доказывая отсутствие молчаливого урезания вычисления) — обрезано только представление.

## D14 — Хук `posttool-check`

**Decision**: в `.claude/settings.json` добавить `PostToolUse` (matcher `Edit|Write`) с ОБЕИМИ
командами сразу (не в два подхода, как допускал `testing-baseline.md`) — к моменту реализации этой
фичи `test:golden` уже существует: `npm run -s typecheck:strict` на `(^|/)src/` и
`npm run -s test:golden` на `(^|/)src/.*(shared|WholesaleTab|ContractTab|AgencyTab|documents)`. Блок
уже подготовлен в `testing-baseline.md:50-59`, переносится буквально.

**Rationale**: REQ-1.7 явно требует активации; отдельного повода откладывать `test:golden`-часть нет —
условие «когда заведён golden-master» выполняется в конце этой же фичи.
