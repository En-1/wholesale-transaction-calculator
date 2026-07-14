# Data Model: Фаза 1 — golden-master

Это тестовая фича — «данные» здесь не бизнес-сущности продукта (те не меняются), а сущности
тест-контура: что тесты потребляют и что они замораживают. Решения по форме — см. [research.md](research.md).

## ApiDataSnapshot (вход, фикстура)

Источник: `tests/fixtures/api-snapshot-2026-07-13.json`, поле `.state`. Форма подтверждена реальным
дампом (см. `research.md` D2):

| Поле | Тип | Строк | Назначение |
|---|---|---|---|
| `export.raw`/`export.parsed` | `string[][]` / `ExportRow[]` | 436 raw (435 данных) | Прайс/атрибуты по группам товара — основной вход `dealCalculations`. |
| `terms.raw`/`terms.parsed` | `string[][]` / `TermsRow[]` | 9 raw (5 данных) | Условия оплаты, транши, маржа-границы по условию. |
| `scoring.raw`/`scoring.parsed` | `string[][]` / `ScoringRow[]` | 55 raw (54 данных) | Скоринговые скидки/акции по аналитической группе. |
| `const.raw`/`const.parsed` | `string[][]` / `ConstDict` | 14 raw | Глобальные константы (цена золота/серебра, НДС, курс тенге, маржинальность по категориям). `parsed` — `Dict`, не массив. |
| `metal.raw`/`metal.parsed` | `string[][]` / `MetalRow[]` | 19 raw (18 данных) | История цены металла по датам (`"Период"` в формате `ДД.MM.ГГГГ`) — вход для `advanceDate`. |

Дополнительно в фикстуре, но НЕ часть `ApiDataSnapshot` (легаси/служебные поля, отбрасываются при
засеве стора): `isError: boolean`, `isLoading: boolean` (не объявлено в текущем `ApiStoreState`),
`version: number` (обёртка persist, не относится к снапшоту).

**Валидация**: фикстура не должна содержать `SCRIPT_URL`/пароль (проверено при получении, см.
`phase-1-task-spec.md`); повторная проверка перед коммитом — `git diff --stat` не показывает
неожиданных бинарных/секретных файлов.

## Сценарий сделки (TestScenario)

Не отдельный файл формата — набор явных вызовов действий стора перед снятием снапшота:

| Поле | Источник | Пример |
|---|---|---|
| Вкладка | выбор тест-файла | `tests/golden/wholesale.dealCalculations.test.tsx` |
| Группировка/металл/условие/акция/скоринг вкл-выкл | `use*Store.getState().set*(...)` до рендера | группировка «Аналитическая», Золото 585, `1.Предоплата`, акция выкл |
| `rowInputs` по строкам | `setRowInput`/`setContractRowInput`/`setAgencyRowInput` с явными `id` из `fixture.state.export.parsed` | масса план `'1'` по выбранным строкам |
| `advanceDate` (если участвует) | явная строка, совпадающая с датой в `fixture.state.metal.parsed` | `'13.01.2026'` |

Соответствие числам `docs/test-scenarios.md` — по структуре, не побитово (см. `research.md` D13).

## Golden-эталон (снапшот)

Файловый `.snap` (vitest `toMatchSnapshot()`), один файл на тест-файл, коммитится в git. Содержимое —
сериализуемая проекция вычисленного состояния:

- **Строки сделки**: `Array.from(groupedByMetal.entries())` — перехваченный первый аргумент
  `downloadSpecification{PDF|XLSX}` (список строк с `.calc = dealCalculations[id]` внутри).
- **Сводный борд**: текстовое содержимое `SummaryBoard`/`DealHealthWidget`/`PaymentScheduleWidget`
  после рендера (`screen.getByText(...)`/`container.textContent`, см. `research.md` D7).
- **`manualDiscount` по строкам**: срез `use*Store.getState().rowInputs` (только `manualDiscount`,
  чтобы дифф не шумел прочими полями) после `applyMassAction`.
- **Payload документа**: аргументы перехваченных `download*` (см. «Мокнутая граница `documents.tsx`» ниже).

**Инвариант**: изменение `.snap`-файла — осознанное действие разработчика (`vitest -u` + ручной review
диффа), не автоматическое молчаливое обновление в CI.

## Известное расхождение / замороженный баг (KnownDeviation)

Не отдельная структура данных — конвенция комментирования прямо в тест-файле рядом с местом снятия
снапшота: `// ИЗВЕСТНЫЙ БАГ <id-находки> (architecture-review.md, <файл:строка>): <суть>. <как это
проявляется в этом снапшоте ИЛИ почему не проявляется здесь и как задокументировано>.` Полный список,
обязательный к покрытию комментарием (не необходимо воспроизводить исполнением — см. `research.md`
D9), — из `docs/phase-1-task-spec.md`:

`agency-nds-no-fallback`, `manual-discount-unclamped`, `safeloss-one-sided-clamp`, `doc-basesum-negative`,
`contract-virtual-nds-divergence`, `totalmetrics-nan-posture-divergence`,
`pricelist-base-price-pdf-vs-screen-xlsx`, `doc-recomputes-base-sum-work`, `rounding-only-in-pdf`,
`discount-representation-pdf-vs-xlsx`.

## Мокнутая граница `documents.tsx` (DocumentPayload contract)

Каждая функция `download*` — отдельный контракт (аргументы НЕ унифицированы между вкладками,
см. `research.md` D8). Снапшотятся аргументы вызова, перехваченные `vi.fn()`:

| Вкладка | Функция | Форма аргументов (позиционные) |
|---|---|---|
| Wholesale | `downloadSpecificationPDF`/`XLSX` | `(groupedData: Map<string, TableRowData[]>, clientName: string, clientInn: string, totals: TotalMetrics)` |
| Wholesale | `downloadPriceListPDF`/`XLSX` | `(data: PriceListRow[], paymentTerm: string, evalSum: number)` |
| Wholesale | `downloadInternalApprovalXLSX` | один объект: `{ rows, client: {name, inn, shipment, shipmentDiamonds}, metrics, dominantTerm, delivery }` |
| Contract | `downloadContractSpecificationPDF`/`XLSX` | как Wholesale, `ContractTableRowData[]` |
| Contract | `downloadContractPriceListPDF`/`XLSX` | `(data, evalSum, clientName, clientInn)` — **другой порядок/состав**, чем Wholesale |
| Contract | `downloadContractInternalApprovalXLSX` | как Wholesale (свой набор полей) |
| Agency | `downloadAgencySpecificationPDF`/`XLSX` | как Wholesale, `AgencyTableRowData[]` |
| Agency | `downloadAgencyPriceListPDF`/`XLSX` | `(data, paymentTerm, evalSum, clientName, clientInn)` — 5 аргументов, ещё один порядок |
| Agency | `downloadAgencyInternalApprovalXLSX` | как Wholesale |

Не в объёме снапшота Фазы 1 (задокументированный пропуск, не молчаливый — см. `research.md` D8):
`download{,Contract}ScoringPDF/XLSX`, `download*ImportTemplateXLSX`.

## Отношения

```
ApiDataSnapshot (фикстура) ──seedApiStore──▶ useApiStore (in-memory, тест)
useApiStore + rowInputs (setRowInput/…) ──useMemo(dealCalculations)──▶ строки сделки + totalMetrics
строки сделки + totalMetrics ──клик «Экспорт»──▶ аргументы download* (мок) ──▶ Golden-эталон (payload)
строки сделки + totalMetrics ──рендер──▶ SummaryBoard/PaymentScheduleWidget (DOM) ──▶ Golden-эталон (борд)
rowInputs + applyMassAction(target) ──▶ rowInputs.manualDiscount ──▶ Golden-эталон (обратная маржа)
```
