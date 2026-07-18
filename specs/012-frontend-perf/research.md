# Research: Фаза 6 — фронтенд-перф/дедуп/чистка (фича 012)

Phase 0 плана. Все NEEDS CLARIFICATION сняты. Ниже — решения владельца кода (эскалация) и **карта
текущего кода** (точные строки, из разведки) по частям A–F.

## Решения владельца кода (эскалация, зафиксировано 2026-07-18)

### D1. Фабрики входных колонок (`input-columns-isomorphic-jsx`)

- **Decision**: НЕ выносить общие фабрики колонок. Ограничиться общими **className-константами** + **bind-
  хелпером** (`get/set` пары стора). Структуру `columns` оставить во вкладке.
- **Rationale**: Полный вынос фабрик колонок = трение с принципом «логика вкладки в одном файле»
  (Конституция I: расчётная логика изолирована по вкладкам). Первые 2 колонки (`metal`/`groupName`) байт-
  в-байт идентичны, но `discount` расходится (Опт добавляет промо-бейдж), а get/set пары различаются 1:1
  по стору. Дедуп className-констант снимает ~основной визуальный дубль без утечки логики вкладки в shared.
- **Alternatives**: полный вынос `createXxxColumn` в shared — отклонён владельцем (трение со стеком/риск).

### F1. `basePriceDisplay`

- **Decision**: **Убрать** как YAGNI.
- **Rationale**: Поле вычисляется (calc.ts) и покрыто unit-тестом, но **не читается** в проде — документы
  берут цену независимым путём (`row.avgPrice` per-price-group + `calc.baseSum`/`pricePerGram` per-deal-row).
  Мёртвое поле. Удаление даёт единственное допустимое изменение golden (отсутствие ключа), прочие значения
  байт-в-байт.
- **Alternatives**: оставить как контрактный инвариант (golden не меняется) — отклонён (мёртвый код честнее убрать).

### E1. `isModalReady`

- **Decision**: **Удалить** мёртвый костыль + ветки `TableSkeleton` на 3 вкладках.
- **Rationale**: `openModal` ставит `true` и никогда не сбрасывает → после первого открытия навсегда `true`,
  прогрессивный рендер не работает. Проще и честнее удалить, чем чинить неиспользуемую оптимизацию.
- **Alternatives**: починить через `useEffect`+`startTransition` — отклонён (нет доказанной пользы, лишний код).

---

## Карта кода (точные строки)

### A. Мемоизация

**`MemoizedTableRow` (изоморфные копии, компаратор без `isPromoApplied`):**
- `WholesaleTab.tsx:110-148` — компаратор 129-147; `isFactZone = index >= 6`; сверяет `id`, `input.massPlan`,
  `input.sumPlan`, `input.manualDiscount`, `input.paymentTerm`, `isActive`, `massDeal`, `sumDeal`, `margin`,
  `profitability`, `finalDiscount`, `scoringDiscount`, `localLimitMargin`, `virtualProfitability`,
  `netProfitabilityRow`. **`isPromoApplied` НЕ сверяется** (но используется в ячейке/подсветке) → баг залипания.
- `ContractTab.tsx:111-148` — `isFactZone = index >= 4`; поля +`input.customLoss`, +`profitabilityWithMetal`;
  без `sumPlan`/`paymentTerm`/`isPromoApplied` (промо в Подряде нет).
- `AgencyTab.tsx:112-150` — `isFactZone = index >= 5`; поля +`input.customLoss`, +`paymentTerm`,
  +`workSumWithMarkup`; без `sumPlan`/`isPromoApplied` (промо в Агенте нет).

**`createColumnHelper` в теле рендера + `columns` useMemo:**
- `WholesaleTab.tsx:867` — `createColumnHelper<TableRowData>()` в теле; `columns` useMemo `869-1073`, deps
  (1073) `[columnHelper, paymentTermOptions, pushHistory, deliveryCost, totalMetrics]` — **`totalMetrics`
  лишний** (проверить, что не используется в ячейках; `deliveryCost` — проверить аналогично).
- `ContractTab.tsx:748` — `createColumnHelper<ContractTableRowData>()`; useMemo `750-900`, deps `[columnHelper, pushHistory]`.
- `AgencyTab.tsx:777` — `createColumnHelper<AgencyTableRowData>()`; useMemo `779-956`, deps `[columnHelper, paymentTermOptions, pushHistory]`.

**`isPromoApplied` (только Опт):**
- `calc.ts:79` (тип `CalcResult`), `514` (дефолт false), `549-573` (вычисление), `645` (возврат).
- Читается: `WholesaleTab.tsx:937` (бейдж «Акция» в ячейке discount), `1055` (подсветка лимита);
  `documents.tsx:61-63` (`resolveLossBg`, опционально `calc.isPromoApplied?`).

### B. Монолит инлайн-JSX (переменные-константы, собираются в `CalculatorLayout`)

- `WholesaleTab.tsx`: `clientProfilePanel:1139-1180`, `headerNode:1182-1305`, `filtersNode:1307-1565`,
  `tableColGroup:1568-1580`, `tableHeaderContent:1582-1609`, `sidebarNode:1611-1628` (уже использует
  вынесенные `DealHealthWidget`/`SummaryBoard`/`PaymentScheduleWidget`), `modalsNode:1630-1886`; return
  `1888-1908` (`CalculatorLayout header/filters/table/sidebar/modals`).
- `ContractTab.tsx`: `clientProfilePanel:975-1010`, `headerNode:1011-1135`, `filtersNode:1136-1437`,
  `sidebarNode:1438-1458`, `modalsNode:1459-…`.
- `AgencyTab.tsx`: `clientProfilePanel:1030-1053`, `headerNode:1054-1168`, `filtersNode:1169-1418`,
  `sidebarNode:1419-1439`, `modalsNode:1440-…`.
- **Проп-контракт документов**: `clientName`/`clientInn`/`totalShipment*` вводятся в
  `clientProfilePanel`/`ClientEditBlock` и напрямую идут в `download*` (`WholesaleTab.tsx:688,718,746-757`).
  Декомпозиция НЕ должна разорвать этот поток (golden document-payload ловит).

### C. Дедуп строк

- `MemoizedTableRow` ×3 изоморфны (layout `<tr>/<td>` 1:1), различие: `isFactZone` порог (6/4/5) + набор
  полей компаратора. → Фабрика `createMemoizedRow` в `shared.tsx`: параметры `factZoneStart` + список полей
  сравнения (+опциональный `isPromoApplied`). Компаратор объединяет общее ядро + доп. поля вкладки.
- Колонки: только общие className-константы + bind-хелпер (решение D1).

### D. Конвенции

**Меню металлов (нативный `mousedown`, идентичны ×3):**
- `WholesaleTab.tsx:215` (`metalMenuOpen`), `224` (`metalWrapRef`), `232-241` (useEffect + `eslint-disable-
  next-line no-restricted-syntax, no-restricted-properties -- Фаза 6` на 238; add/removeEventListener 239-240);
  JSX попапа `1328-1360` (raw `<div>` + чекбоксы `METAL_OPTIONS.map`, `toggleMetal`).
- `ContractTab.tsx:203/212/218-227` + JSX `1158-1179`.
- `AgencyTab.tsx:205/216/232-241` + JSX `1158-1191`.
- **`UiPopover`** (`shared.tsx:551-580`, на `@floating-ui` `useClick/useDismiss/useRole`) **уже сам
  закрывается по клику-вне/Escape** — оборачиваем попап металлов в `UiPopover`, содержимое (чекбоксы-
  мультиселект) остаётся панелью. `UiListbox` (479-542) — single-select, для мультивыбора не обязателен.
  → Нативный listener + `eslint-disable` удаляются.

**`handleWheel` (читает `document.activeElement`):**
- `shared.tsx:673-749` — `NumberInput`; `689` (`local` state); `704-716` — `handleWheel`, строка `706`
  `if (document.activeElement !== t) return;` (блок прокрутки, если поле не в фокусе). eslint-disable рядом
  НЕТ (но grep `document.activeElement` должен стать пустым). Нет собственного `onFocus`/`ref`.
  → Добавить `isFocused` флаг через `onFocus`/`onBlur` (у input уже есть `onBlur={commit}` на 736 — дополнить).

### E. Импорт / isModalReady

**Импорт XLSX (`handleFileUpload`, синхронный, без индикации/guard, ×3):**
- `WholesaleTab.tsx:769-832` (`file.arrayBuffer()` → `ExcelJS.Workbook().xlsx.load` → `ws.eachRow` →
  `pushHistory()`+`setRowInputs`; `finally` сброс `fileInputRef.value=''`).
- `ContractTab.tsx:659+`, `AgencyTab.tsx:691+` — тот же паттерн.
- **Нет `isImporting`** (grep 0). Кнопка импорта `WholesaleTab.tsx:1190-1197` всегда кликабельна.
- **Образец спиннер+disable** (экспорт): `WholesaleTab.tsx:229-230` (`isExportingPdf`/`isExportingXlsx`),
  кнопки `1665-1691` (`disabled={...}` + `{isExportingXlsx ? <Icons.Spinner/> : <Icons.Excel/>}`).
- Тосты — `sonner` (`toast.error/success/info`). → Добавить `isImporting` state + disable + спиннер + guard
  (ранний `return` если `isImporting`) + тост при пустом/битом файле.

**`isModalReady` (мёртвый костыль):**
- `WholesaleTab.tsx:217` (state), `218-221` (`openModal` ставит `true`, сбросов нет), ветки `TableSkeleton`
  `1648,1731,1856`; закрытие `onClose` (1640,1697,1825) трогает только `activeModal`.
- `ContractTab.tsx:205-208` + ветки `1477,1547,1624`; `AgencyTab.tsx:207-212` + ветки `1446,1498`.
  → Удалить state + ветки `TableSkeleton`, рендерить модалку сразу.

### F. Чистка

**Фокус-ревалидация (нет in-flight guard):**
- `App.tsx:133-150` (mount-эффект + focus listener); `141-144` `revalidate = () => { void fetchAllSheets().catch(()=>{}); }`
  БЕЗ signal/guard; `146-149` cleanup (`controller.abort()` только mount + снятие listener).
- `shared.tsx:2390-2426` — `fetchAllSheets`, без флага `isFetching`/`inFlight`. `2472` — второй вызов из
  `useDealActions.handleResetAll`. → Дедуп in-flight: не стартовать повторный fetch, пока идёт текущий
  (модульный/сторовый флаг или promise-guard в `fetchAllSheets`).

**`migrate`:**
- `useApiStore` `shared.tsx:1259-1265` (`if (version !== 1) {…} else {return persistedState}` — обе ветки
  достижимы, оставить).
- `createDealStore` `shared.tsx:1524-1536` (`if (version !== persistVersion) {return {...setRows(rows), past:[],future:[]}}`
  / `else {return {...persisted, past:[],future:[]}}`); `merge` (1540-1541) **безусловно** чистит
  `past/future`. → else-ветка чистит только `past/future`, что дублирует `merge` → упростить (мёртвая часть).

**`partialize`:**
- `useAppStore` `shared.tsx:1307-1311` (перечисляет 3 поля, функций нет — ок).
- `createDealStore` `shared.tsx:1514-1519` (`const rest={...state}; delete rest.past; delete rest.future; return rest`)
  — `rest` содержит экшены-функции (отсекаются JSON.stringify, но неявно). → Возвращать явный whitelist
  сериализуемых полей (без функций).

**`basePriceDisplay` (удалить):**
- Присвоения: `calc.ts:517` (`avgs.avgPrice`, Опт), `741` (`avgs.avgWorkPrice`, Подряд), `961` (Агент).
- Типы: `calc.ts:83` (`CalcResult`), `109` (`ContractCalcResult`), `140` (`AgencyCalcResult`).
- Тест: `tests/unit/calc.docFields.test.ts:35,56,83,115`.
- Golden-ключ в снапшотах: `wholesale.dealCalculations`, `agency.dealCalculations`, `contract.dealCalculations`,
  `document-payload`, `edge-cases`. `documents.tsx` поле НЕ читает. → Удалить поле везде; `vitest -u`;
  проверить diff = только исчезновение ключа `basePriceDisplay`, прочие значения байт-в-байт.

---

## Общие best-practices (стек зафиксирован)

- **React.memo + компаратор**: объединять общее ядро полей + доп. поля вкладки; для Опта добавить
  `isPromoApplied`. Альтернатива — render-fingerprint (одна строка сравнения), но явный список полей ближе
  к текущему коду (меньше риск). **Выбор**: явный список полей в фабрике + опциональный `isPromoApplied`.
- **Модульный `columnHelper`**: `createColumnHelper<T>()` на уровне модуля (по одному на тип строки во
  вкладке) — стабильная ссылка, `columns` useMemo мемоизируется реально.
- **`UiPopover` для мультивыбора**: панель = существующие чекбоксы; `UiPopover` берёт на себя dismiss.
- **In-flight guard**: минимальный (не менять семантику успеха/ошибки) — не плодить новых нативных
  слушателей; guard над существующим контуром SWR.
