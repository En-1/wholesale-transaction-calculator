# Data Model: Фаза 6 (фича 012)

Фича — рефактор фронтенда, «сущности» здесь = структуры кода (не доменные данные). Доменная модель
расчёта (`*CalcResult`, строки, скоринг) **не меняется** — кроме удаления поля `basePriceDisplay`.

## Изменяемые/создаваемые структуры

### `createMemoizedRow` (новая фабрика, `shared.tsx`)

Единая фабрика memoized-строки таблицы (заменяет 3 изоморфные копии).

- **Вход (параметры фабрики)**: `factZoneStart: number` (порог `isFactZone`: Опт 6 / Подряд 4 / Агент 5);
  `comparatorFields` — список ключей `input`/`calc` для сравнения (общее ядро + доп. поля вкладки);
  `hasPromo?: boolean` (Опт → сверять `calc.isPromoApplied`).
- **Выход**: `React.memo`-компонент строки с единой разметкой `<tr>/<td>` и компаратором.
- **Инвариант**: разметка/классы строки байт-в-байт как прежде; компаратор возвращает `false` при любом
  изменении сверяемого поля (**включая `isPromoApplied` для Опта** — фикс залипания).

### Модульный `columnHelper` (в каждой вкладке)

- `createColumnHelper<TableRowData>()` / `<ContractTableRowData>()` / `<AgencyTableRowData>()` — на уровне
  модуля (константа), не в теле компонента. Стабильная ссылка между рендерами.
- `columns` useMemo: deps минимальны. Опт: убрать `totalMetrics` (и `deliveryCost`, если не используется
  в ячейках — проверить). Подряд/Агент — как есть.

### Общие className-константы + `bind`-хелпер (`shared.tsx`)

- Константы Tailwind-классов ячеек/заголовков, общих для 3 вкладок (первые колонки идентичны).
- `bind`-хелпер: обёртка над `get/set` пары стора для input-колонок (устраняет дубль get/set-плейсхолдеров),
  структура `columns` остаётся во вкладке (решение D1).

### Презентационные memo-компоненты (декомпозиция монолита)

Именованные `React.memo`-обёртки (в файле вкладки; в `shared.tsx` — только если реально общие):

- `DealHeaderBar` — из `headerNode` (кнопки импорт/экспорт, попапы прайс/скоринг/профиль/доставка).
- `ClientProfilePanel` — из `clientProfilePanel` (реквизиты клиента + отгрузки).
- `DealSidebar` — из `sidebarNode` (уже компонует `DealHealthWidget`/`SummaryBoard`/`PaymentScheduleWidget`).
- Модалки (`export`/`scoring`/`price`) — memo-обёртки (`modalsNode`).
- **Инвариант пропсов**: `clientName`/`clientInn`/`totalShipment*` и прочие поля, питающие `download*`
  payload, передаются без изменения формы (golden document-payload ловит).

### `NumberInput` фокус-флаг (`shared.tsx`)

- Новый `isFocused` (`useState`) + `onFocus` → `true`, `onBlur` → `false` (дополнить существующий
  `onBlur={commit}`). `handleWheel` использует `isFocused` вместо `document.activeElement`.

### Попап металлов на `UiPopover` (3 вкладки)

- `metalMenuOpen`/`metalWrapRef`/нативный `useEffect(mousedown)` → удаляются. Кнопка+панель чекбоксов
  оборачиваются в `UiPopover` (dismiss по клику-вне/Escape — встроенный). `toggleMetal`/`METAL_OPTIONS`
  без изменений.

### Импорт XLSX `isImporting` (3 вкладки)

- Новый `isImporting` (`useState`). `handleFileUpload`: ранний `return` если `isImporting` (guard);
  `setIsImporting(true)` в начале, `finally { setIsImporting(false) }`; кнопка `disabled={isImporting}` +
  спиннер (паттерн экспорта); `toast.error/info` при пустом/битом файле.

### `basePriceDisplay` — удаление

- Удалить из типов `CalcResult`/`ContractCalcResult`/`AgencyCalcResult` (calc.ts:83/109/140) и присвоений
  (517/741/961). Убрать ассерты из `tests/unit/calc.docFields.test.ts`. Обновить golden (`vitest -u`) —
  исчезает только ключ.

### Nits состояния

- **In-flight guard** фокус-ревалидации: не стартовать повторный `fetchAllSheets`, пока идёт текущий.
- **`migrate`** `createDealStore`: упростить else-ветку (её эффект `past:[],future:[]` дублирует `merge`).
- **`partialize`** `createDealStore`: явный whitelist сериализуемых полей (без функций).

## State transitions

Единственный «переход состояния» с поведенческим смыслом — `isImporting` (`false → true → false`) и
`isFocused` (`false ↔ true`). Оба локальны, не влияют на расчёт/persist. `isModalReady` — **удаляется**.
