# Tasks: Фронтенд — производительность, де-дуп UI, чистка (Фаза 6, фича 012)

**Input**: plan.md, spec.md (US1–US6), research.md (карта кода, точные строки), data-model.md,
contracts/refactor-invariants.md, quickstart.md.

**Стек**: React 18 + TS + Tailwind + Zustand(+persist) + `@headlessui`/`@floating-ui` + ExcelJS + sonner.
Новых зависимостей нет. Behavior-preserving: golden байт-в-байт (кроме удаления ключа `basePriceDisplay`).

**Организация**: фазы = части плана в порядке реализации (F-1 → A → C → B → D → E → F-rest). Под-коммит на
часть; после каждой — `git diff tests/golden/__snapshots__/` пуст (кроме F-1) + `typecheck:strict`/`lint`/
`test` зелёные. `[P]` = можно параллельно (разные файлы/без зависимостей). Story-метки [US1..US6] по spec.

**⏸️ Модель**: база Sonnet/high. В конце — `/model → Opus/high` для аудита компаратора (часть A) и
`code-review`. Гейты `formula-verifier`/`code-reviewer` — на Opus.

---

## Phase 1: Setup

- [ ] T001 Свериться с research.md (точные строки A–F) и contracts/refactor-invariants.md; снять baseline:
      `npm run typecheck:strict && npm run lint && npm test` зелёные; сохранить текущий `git status` чистым.

---

## Phase 2: Foundational — заморозка эталона (часть F-1, идёт первой)

**Цель**: удалить `basePriceDisplay` первым — единственное касание calc.ts+golden; дальше golden = стабильный
эталон, любой сдвиг = регрессия. **Blocking**: должно завершиться до A–F-rest.

- [ ] T002 [US6] Удалить поле `basePriceDisplay` из типов в src/calc.ts: `CalcResult` (стр. ~83),
      `ContractCalcResult` (~109), `AgencyCalcResult` (~140).
- [ ] T003 [US6] Удалить присвоения `basePriceDisplay` в src/calc.ts: `computeWholesaleDeal` (~517),
      `computeContractDeal` (~741), `computeAgencyDeal` (~961). Убедиться, что удаляемые `avgs.avgPrice`/
      `avgs.avgWorkPrice` больше нигде не требуются только ради этого поля (иначе оставить вычисление).
- [ ] T004 [US6] Проверить src/documents.tsx: поле `basePriceDisplay` не читается (grep) — правок логики
      нет; если фигурирует в типах-сигнатурах download* — синхронизировать удаление поля.
- [ ] T005 [US6] Убрать ассерты `basePriceDisplay` из tests/unit/calc.docFields.test.ts (стр. ~35,56,83,115).
- [ ] T006 [US6] Обновить golden: `npm test -- -u` (или `vitest run -u`); **вручную проверить diff
      снапшотов** = ТОЛЬКО исчезновение строк `basePriceDisplay`, прочие значения байт-в-байт. Иной сдвиг = STOP.
- [ ] T007 [US6] Прогон `typecheck:strict`/`lint`/`test` зелёный. **Под-коммит** «refactor(012-F1): убрать
      мёртвое поле basePriceDisplay (calc+тест+golden-ключ)».

**Checkpoint**: golden теперь стабильный эталон без `basePriceDisplay`. Далее `git diff __snapshots__/` ПУСТ.

---

## Phase 3: Часть A — корректность мемоизации (US1 промо-бейдж, US2 отзывчивость) [аудит на Opus]

**Цель**: модульный `columnHelper`, минимальные deps `columns`, компаратор строки сверяет `isPromoApplied`.
**Independent test**: промо-переключение не залипает (визуально); `columns` не пересобирается на ввод (Profiler).

- [ ] T008 [US2] src/WholesaleTab.tsx: вынести `createColumnHelper<TableRowData>()` (стр. ~867) на уровень
      модуля (константа вне компонента). Обновить ссылку в `columns` useMemo.
- [ ] T009 [P] [US2] src/ContractTab.tsx: `createColumnHelper<ContractTableRowData>()` (~748) → уровень модуля.
- [ ] T010 [P] [US2] src/AgencyTab.tsx: `createColumnHelper<AgencyTableRowData>()` (~777) → уровень модуля.
- [ ] T011 [US2] src/WholesaleTab.tsx: из deps `columns` useMemo (стр. ~1073) убрать `totalMetrics`;
      проверить, используется ли `deliveryCost` внутри ячеек — если нет, убрать и его; `columnHelper` из
      deps убрать (теперь модульная стабильная ссылка). Не менять содержимое колонок.
- [ ] T012 [US1] src/WholesaleTab.tsx: в компаратор `MemoizedTableRow` (стр. 129-147) добавить сверку
      `calc.isPromoApplied` (prev vs next) — фикс залипшего бейджа/фона. Убедиться, что при равных прочих
      полях смена промо → компаратор возвращает `false`.
- [ ] T013 [US1] Ручная визуальная проверка (стенд): переключение акции для строки Опта — бейдж «Акция/Скор»
      и фон обновляются немедленно (туда-обратно). `git diff __snapshots__/` ПУСТ.
- [ ] T014 [US2] `typecheck:strict`/`lint`/`test` зелёные. **Под-коммит** «refactor(012-A): columnHelper
      модульный, deps columns минимальны, компаратор строки +isPromoApplied».

---

## Phase 4: Часть C — дедуп строк + className-константы/bind (US5)

**Цель**: одна фабрика `createMemoizedRow` в shared.tsx (×3→1); общие className-константы + bind-хелпер;
структура `columns` остаётся во вкладке (решение D1). **Independent test**: grep не находит 3 копий; golden пуст.

- [ ] T015 [US5] src/shared.tsx: добавить фабрику `createMemoizedRow({ factZoneStart, comparatorFields,
      hasPromo? })` — единая разметка `<tr>/<td>` (как в WholesaleTab.tsx:110-148) + компаратор (общее ядро
      полей + доп. поля вкладки + опциональный `isPromoApplied`). Экспортировать.
- [ ] T016 [US5] src/WholesaleTab.tsx: заменить локальный `MemoizedTableRow` (110-148) на
      `createMemoizedRow({ factZoneStart: 6, comparatorFields: [...], hasPromo: true })`. Поля компаратора —
      как в текущем (вкл. `sumPlan`,`paymentTerm`,`netProfitabilityRow`) + `isPromoApplied` (из части A).
- [ ] T017 [P] [US5] src/ContractTab.tsx: заменить `MemoizedTableRow` (111-148) на `createMemoizedRow`
      ({ factZoneStart: 4, поля вкл. `customLoss`,`profitabilityWithMetal`; без promo/sumPlan/paymentTerm }).
- [ ] T018 [P] [US5] src/AgencyTab.tsx: заменить `MemoizedTableRow` (112-150) на `createMemoizedRow`
      ({ factZoneStart: 5, поля вкл. `customLoss`,`paymentTerm`,`workSumWithMarkup`; без promo/sumPlan }).
- [ ] T019 [US5] src/shared.tsx: вынести общие className-константы ячеек/заголовков (первые колонки
      metal/groupName байт-в-байт идентичны на 3 вкладках) + `bind`-хелпер для get/set пар стора input-колонок.
- [ ] T020 [US5] Применить className-константы + bind во всех 3 вкладках; структуру `columns` НЕ выносить
      (остаётся во вкладке). Разметка/классы колонок байт-в-байт как прежде.
- [ ] T021 [US5] `git diff __snapshots__/` ПУСТ; `typecheck:strict`/`lint`/`test` зелёные; grep подтверждает
      одну фабрику строки. **Под-коммит** «refactor(012-C): createMemoizedRow ×3→1 + className-константы/bind».

---

## Phase 5: Часть B — декомпозиция монолита (US2 отзывчивость, US5 читаемость)

**Цель**: презентационные memo-компоненты (`DealHeaderBar`/`ClientProfilePanel`/`DealSidebar`/модалки);
расчётные useMemo/хендлеры остаются в контейнере. **Проп-контракт payload документов НЕ менять**.
**Independent test**: ввод в таблицу не перерисовывает шапку/сайдбар (Profiler); golden document-payload пуст.

- [ ] T022 [US2] src/WholesaleTab.tsx: вынести `clientProfilePanel` (1139-1180) в `React.memo`-компонент
      `ClientProfilePanel` (пропсы: clientName/clientInn/setClientName/setClientInn/totalShipment*/…). Форма
      пропсов, питающих download* payload, не меняется.
- [ ] T023 [US2] src/WholesaleTab.tsx: вынести `headerNode` (1182-1305) в `React.memo` `DealHeaderBar`
      (пропсы: колбэки импорт/экспорт/openModal, попапы прайс/скоринг/профиль/доставка).
- [ ] T024 [US2] src/WholesaleTab.tsx: вынести `sidebarNode` (1611-1628) в `React.memo` `DealSidebar`
      (компонует DealHealthWidget/SummaryBoard/PaymentScheduleWidget; пропсы totalMetrics/dominantTermData/
      paymentScheduleItems). Модалки (`modalsNode` 1630-1886) — memo-обёртка(и).
- [ ] T025 [P] [US5] src/ContractTab.tsx: аналогичная декомпозиция (clientProfilePanel:975-1010,
      headerNode:1011-1135, sidebarNode:1438-1458, modalsNode:1459+). Нет промо/scoring-специфики Опта.
- [ ] T026 [P] [US5] src/AgencyTab.tsx: аналогично (clientProfilePanel:1030-1053, headerNode:1054-1168,
      sidebarNode:1419-1439, modalsNode:1440+). Нет 'scoring' модалки.
- [ ] T027 [US2] Ручная проверка (Profiler): ввод в ячейку не перерисовывает вынесенные memo-компоненты.
      `git diff __snapshots__/` ПУСТ (особенно document-payload). `typecheck:strict`/`lint`/`test` зелёные.
      **Под-коммит** «refactor(012-B): декомпозиция монолита в memo-компоненты (3 вкладки)».

---

## Phase 6: Часть D — конвенции строгого стека (US3)

**Цель**: меню металлов на `UiPopover` (убрать нативный `mousedown` ×3); `handleWheel` на React-фокус.
**Independent test**: grep `document.addEventListener`/`document.activeElement` пуст; eslint-disable сняты; lint зелёный.

- [ ] T028 [US3] src/WholesaleTab.tsx: попап металлов (state 215, ref 224, useEffect mousedown 232-241,
      JSX 1328-1360) → обернуть кнопку+панель чекбоксов в `UiPopover` (shared.tsx:551-580, сам делает
      dismiss). Удалить `metalWrapRef`, нативный useEffect и `eslint-disable no-restricted-syntax/properties`.
      `toggleMetal`/`METAL_OPTIONS` без изменений.
- [ ] T029 [P] [US3] src/ContractTab.tsx: то же (state 203, ref 212, useEffect 218-227, JSX 1158-1179).
- [ ] T030 [P] [US3] src/AgencyTab.tsx: то же (state 205, ref 216, useEffect 232-241, JSX 1158-1191).
- [ ] T031 [US3] src/shared.tsx: `NumberInput` (673-749) — добавить `isFocused` state + `onFocus`→true/
      `onBlur`→false (дополнить существующий `onBlur={commit}` на 736); `handleWheel` (704-716, стр. 706)
      заменить `document.activeElement !== t` на проверку `isFocused`. Поведение прокрутки то же.
- [ ] T032 [US3] Grep: `document.addEventListener`/`document.activeElement` в src/ пусто; `eslint-disable`
      на no-restricted-syntax/properties/globals для этих мест сняты. `git diff __snapshots__/` ПУСТ;
      `typecheck:strict`/`lint`/`test` зелёные. **Под-коммит** «refactor(012-D): UiPopover меню металлов ×3
      + handleWheel React-фокус (снять eslint-disable)».

---

## Phase 7: Часть E — импорт XLSX индикация/guard + удалить isModalReady (US4)

**Цель**: `isImporting`+disable+спиннер+guard+тост; удалить мёртвый `isModalReady`.
**Independent test**: импорт показывает спиннер/disable, повторный клик игнорируется, битый файл → тост;
модалки открываются без isModalReady.

- [ ] T033 [US4] src/WholesaleTab.tsx: добавить `isImporting` state; `handleFileUpload` (769-832) — ранний
      `return` если `isImporting` (guard), `setIsImporting(true)` в начале, `finally { setIsImporting(false) }`;
      кнопка импорта (1190-1197) `disabled={isImporting}` + спиннер (паттерн экспорта 229-230/1665-1691);
      `toast.error/info` при пустом/битом файле.
- [ ] T034 [P] [US4] src/ContractTab.tsx: то же для `handleFileUpload` (659+) и кнопки импорта.
- [ ] T035 [P] [US4] src/AgencyTab.tsx: то же для `handleFileUpload` (691+) и кнопки импорта.
- [ ] T036 [US4] src/WholesaleTab.tsx: удалить `isModalReady` (state 217, установка в openModal 218-221) и
      ветки `{!isModalReady ? <TableSkeleton/> : (...)}` (1648,1731,1856) — рендерить содержимое модалки сразу.
- [ ] T037 [P] [US4] src/ContractTab.tsx: удалить `isModalReady` (205-208) + ветки (1477,1547,1624).
- [ ] T038 [P] [US4] src/AgencyTab.tsx: удалить `isModalReady` (207-212) + ветки (1446,1498).
- [ ] T039 [US4] Grep `isModalReady` в src/ пусто; ручная проверка импорта/модалок (стенд). `git diff
      __snapshots__/` ПУСТ; `typecheck:strict`/`lint`/`test` зелёные. **Под-коммит** «refactor(012-E): импорт
      XLSX индикация+guard+тост; удалить мёртвый isModalReady (3 вкладки)».

---

## Phase 8: Часть F-rest — чистка состояния (US6)

**Цель**: in-flight guard фокус-ревалидации; упростить `migrate` else; `partialize` без функций.
**Independent test**: двойной фокус не запускает 2 fetch; migrate без мёртвой ветки; partialize whitelist.

- [ ] T040 [US6] src/shared.tsx: `fetchAllSheets` (2390-2426) — добавить in-flight guard (модульный/сторовый
      флаг или promise-guard): пока идёт текущий запрос, повторный `fetchAllSheets` (из App.tsx:141-144
      revalidate и/или handleResetAll:2472) не стартует второй параллельный. Семантику успеха/ошибки НЕ менять.
- [ ] T041 [US6] src/shared.tsx: `createDealStore.migrate` (1524-1536) — упростить: эффект else-ветки
      (`past:[],future:[]`) дублируется безусловным `merge` (1540-1541); привести к минимальной форме без
      мёртвой части. Наблюдаемая гидрация не меняется. `useApiStore.migrate` (1259-1265) не трогать (обе
      ветки достижимы).
- [ ] T042 [US6] src/shared.tsx: `createDealStore.partialize` (1514-1519) — возвращать явный whitelist
      сериализуемых полей (без экшенов-функций) вместо `{...state}` минус past/future. Персистируемый набор
      тот же (функции и так отсекались JSON).
- [ ] T043 [US6] `git diff __snapshots__/` ПУСТ; `typecheck:strict`/`lint`/`test` зелёные; store-тесты Фазы 5
      (migrate/partialize/persist) зелёные. **Под-коммит** «refactor(012-F): in-flight guard ревалидации,
      migrate без мёртвой else, partialize whitelist».

---

## Phase 9: Гейты и smoke (⏸️ переключение на Opus/high)

- [ ] T044 Ручной визуальный smoke на стенде (quickstart.md чек-лист): таблица/скролл/виртуализация,
      промо-переключение, отзывчивость ввода, попап металлов, колесо, импорт (спиннер/guard/тост), модалки;
      + перенос из Фазы 5 (гидрация persist в браузере, сетевая устойчивость fetchAllSheets, форма входа тех).
- [ ] T045 `/speckit-analyze` — согласованность spec/plan/tasks (перед MR).
- [ ] T046 ⏸️ **Opus/high**: `/speckit-verify` (`formula-verifier`) — неизменность расчёта (golden байт-в-байт,
      кроме basePriceDisplay). Аудит корректности компаратора мемоизации (часть A).
- [ ] T047 ⏸️ **Opus/high**: `/speckit-review` (`code-reviewer`) — ревью полного diff фичи 012.
- [ ] T048 Обновить docs/refactoring-roadmap.md: Фаза 6 закрыта → роадмап рефакторинга завершён (8/8 тем).

---

## Зависимости

- Phase 2 (F-1) — **blocking**: до всех остальных (стабилизирует golden-эталон).
- Phase 3 (A) до Phase 4 (C): компаратор `isPromoApplied` из A переносится в фабрику `createMemoizedRow`.
- Phase 4 (C) до Phase 5 (B): строки унифицированы до декомпозиции контейнера (меньше конфликтов).
- Phase 6 (D), 7 (E), 8 (F-rest) — относительно независимы между собой (разные места), можно после B.
- Phase 9 — после всех частей.

## Параллельные возможности

- Внутри частей A/C/B/D/E: правки ContractTab и AgencyTab (`[P]`) — разные файлы, идут параллельно после
  того, как паттерн отлажен на WholesaleTab.
- F-1 и F-rest — раздельны (F-1 первым как foundational; F-rest в конце).

## MVP / порядок сдачи

MVP-инкремент = Phase 2 (F-1) + Phase 3 (A): убрано мёртвое поле + исправлен баг залипания промо +
отзывчивость ввода — уже ценность. Далее C/B/D/E/F-rest наращивают дедуп/конвенции/UX. Гейты (Phase 9) —
обязательны перед завершением фичи.
