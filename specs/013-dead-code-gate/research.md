# Research: Дед-код гейт + чистка неиспользуемого (013)

## Контекст

Задача без открытых `NEEDS CLARIFICATION` — task-spec (`docs/closeout-dead-code-task-spec.md`) уже
содержит точный список находок. Research здесь — не выбор технологии (стек зафиксирован), а
**верификация периметра**: перепроверить список замером на текущем HEAD и разметить точный способ
правки каждой находки (удалить / `_`-префикс), чтобы Phase 1/tasks не гадали.

## Замер (истина на HEAD, 2026-07-21)

Команда: `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` (флаги переданы через CLI, чтобы не
трогать `tsconfig.json` до Phase Implement) → **ровно 20 ошибок**, совпадают 1:1 со списком из
task-spec:

```
src/AgencyTab.tsx(12,1)    TS6192 — весь импорт Disclosure/DisclosureButton/DisclosurePanel неиспользуем
src/AgencyTab.tsx(29,8)    TS6133 — type ExportRow
src/AgencyTab.tsx(31,8)    TS6133 — type ScoringRow
src/AgencyTab.tsx(42,3)    TS6133 — parseUserInputPercent
src/AgencyTab.tsx(662,9)   TS6133 — const paymentScheduleTopContent (useMemo, JSX, никуда не передаётся)
src/ContractTab.tsx(30,8)  TS6133 — type ExportRow
src/ContractTab.tsx(32,8)  TS6133 — type ScoringRow
src/ContractTab.tsx(43,3)  TS6133 — parseUserInputPercent
src/ContractTab.tsx(635,9) TS6133 — const paymentScheduleTopContent (useMemo, JSX, никуда не передаётся)
src/documents.tsx(872,77)  TS6133 — dominantTerm (деструктурирован из WholesaleInternalApprovalPayload)
src/documents.tsx(1166,120) TS6133 — clientInn (позиционный параметр downloadContractPriceListXLSX)
src/documents.tsx(1230,85) TS6133 — dominantTerm (деструктурирован из ContractInternalApprovalPayload)
src/documents.tsx(1480,137) TS6133 — clientInn (позиционный параметр downloadAgencyPriceListXLSX)
src/documents.tsx(1558,83) TS6133 — dominantTerm (деструктурирован из AgencyInternalApprovalPayload)
src/shared.tsx(44,3)       TS6133 — FloatingFocusManager
src/shared.tsx(64,13)      TS6133 — parsePercent (локальный импорт; уже покрыт прямым `export {...} from './calc'`)
src/shared.tsx(64,50)      TS6133 — isNotZeroGroup (аналогично)
src/WholesaleTab.tsx(31,8) TS6133 — type ExportRow
src/WholesaleTab.tsx(33,8) TS6133 — type ScoringRow
src/WholesaleTab.tsx(45,3) TS6133 — parseUserInputPercent
```

Текущий `npm run lint` (без изменений правил) — 0 ошибок/0 предупреждений на этом же коде (правило
`no-unused-vars` сейчас `off`, поэтому список выше линт не ловит — это и есть предмет гейта).

## Решения по каждой группе находок

### 1. Неиспользуемые импорты-типы (`ExportRow`, `ScoringRow`) — 3×2 = 6 находок

- **Decision**: удалить именованные импорты `type ExportRow`, `type ScoringRow` из импорт-блока
  `Icons, NumberInput, ...` в `WholesaleTab.tsx`, `ContractTab.tsx`, `AgencyTab.tsx`. Остальные импорты
  в этом же блоке (`AgencyRowInputState`, `TermsRow` и т.д.) используются — блок не удаляется целиком,
  только две строки в каждом файле.
- **Rationale**: чистые импорты типов, нет side-effect; `tsc` подтверждает отсутствие использования в
  файле.
- **Alternatives considered**: оставить как есть под `_`-префиксом — неприменимо, импорты типов не
  параметры контрактной сигнатуры, префикс `_` для них не идиоматичен и не решает задачу (импорт всё
  равно не нужен).

### 2. Целиком неиспользуемый импорт `Disclosure*` (AgencyTab:12) — 1 находка

- **Decision**: удалить всю строку `import { Disclosure, DisclosureButton, DisclosurePanel } from
  '@headlessui/react';` — `grep` в файле не находит других использований этих трёх имён.
- **Rationale**: TS6192 явно говорит «все импорты в декларации неиспользуемы»; других ссылок нет.

### 3. `parseUserInputPercent` — 3 находки (Wholesale/Contract/Agency)

- **Decision**: удалить именованный импорт `parseUserInputPercent` из того же импорт-блока в каждом
  из трёх табов.
- **Rationale**: подтверждено `grep` — имя не встречается в теле файлов (в отличие от `shared.tsx`,
  где оно используется в `massAction*`).

### 4. `paymentScheduleTopContent` (локаль, ContractTab/AgencyTab) — 2 находки

- **Decision**: удалить весь блок `const paymentScheduleTopContent = useMemo(() => {...}, [...]);` в
  обоих файлах.
- **Rationale**: `grep -n "paymentScheduleTopContent"` в каждом файле даёт ровно одно вхождение — само
  объявление; значение нигде не передаётся в JSX/пропсы. Чистый `useMemo` без побочных эффектов —
  удаление не меняет рендер.
- **Constitution note**: WholesaleTab не содержит этой переменной вовсе (уже отсутствует) — значит,
  виджет `PaymentScheduleWidget` в актуальной версии Wholesale получает контент иначе; удаление в
  Contract/Agency приводит их к тому же состоянию, не вводя новое поведение.

### 5. `dominantTerm` в `documents.tsx` (3 функции) — 3 находки

- **Decision**: убрать `dominantTerm` из деструктуризации параметра в
  `downloadInternalApprovalXLSX`, `downloadContractInternalApprovalXLSX`,
  `downloadAgencyInternalApprovalXLSX` (строки 872/1230/1558). Тип пейлоада (`WholesaleInternalApprovalPayload`
  и т.п., строка 32: `dominantTerm: unknown;`) не меняется — поле остаётся частью контракта, вызывающий
  код продолжает собирать и передавать объект как раньше.
- **Rationale**: строка 28 файла уже документирует это как известное: «dominantTerm передаётся, но в
  документе не используется (unknown)». Деструктуризация — не позиционный параметр, убрать имя из
  паттерна безопасно и не требует `_`-префикса (в отличие от позиционных параметров).
- **Alternatives considered**: префикс `_dominantTerm` в деструктуризации — работает, но раз
  проще и чище просто не деструктурировать неиспользуемое поле, task-spec явно предписывает «убрать из
  деструктуризации».

### 6. `clientInn` в `documents.tsx` (2 функции) — 2 находки

- **Decision**: переименовать параметр в `_clientInn` в `downloadContractPriceListXLSX` (позиция 4/4)
  и `downloadAgencyPriceListXLSX` (позиция 5/6) — **не убирать из сигнатуры**.
- **Rationale**: это позиционные параметры (не деструктуризация); `AgencyTab.tsx:824` и
  `ContractTab.tsx:816` вызывают эти функции, передавая `clientInn` по позиции, и в
  `downloadAgencyPriceListXLSX` после `clientInn` идёт ещё `markupPrice` — удаление сломало бы
  позиционное сопоставление аргументов у всех вызывающих. Sibling-функции (`downloadContractPriceListPDF`,
  `downloadAgencyPriceListPDF`, `*SpecificationXLSX`) реально используют `clientInn` для строки «Клиент /
  ИНН» — расхождение PDF/XLSX уже задокументировано как известный факт продукта
  (`docs/testing-baseline.md` → `pricelist-base-price-pdf-vs-screen-xlsx` и аналоги); эта задача его не
  трогает, только называет неиспользуемый параметр по конвенции гейта.

### 7. `FloatingFocusManager`, `parsePercent`, `isNotZeroGroup` в `shared.tsx` — 3 находки

- **Decision**:
  - `FloatingFocusManager` (импорт из `@floating-ui/react`, строка 44) — удалить из импорт-блока,
    других ссылок нет.
  - `parsePercent`, `isNotZeroGroup` (строка 64, импорт из `./calc`) — удалить из этого локального
    импорта. Оба имени всё равно ре-экспортируются наружу отдельной строкой `export { parseNum,
    parsePercent, parseUserInputPercent, isNotZeroGroup } from './calc';` (строка 2324) — это
    **прямой pass-through реэкспорт**, он импортирует из `./calc` независимо от локального импорта на
    строке 64 и не требует локального биндинга. `parseNum` и `parseUserInputPercent` в той же строке 64
    остаются — они используются локально (`massAction*`, `format*`).
- **Rationale**: `tsc` подтверждает — локальные биндинги `parsePercent`/`isNotZeroGroup` из строки 64
  нигде не читаются в теле файла; внешние потребители (другие файлы, импортирующие `parsePercent` из
  `shared.tsx`) продолжат получать те же функции через реэкспорт на строке 2324 — публичный контракт
  `shared.tsx` не меняется.
- **Verification**: после удаления — `grep -rn "from '\''\./shared'\''" src/` + проверка, что
  `parsePercent`/`isNotZeroGroup` как импортируемые из `shared` в других файлах продолжают резолвиться
  (реэкспорт остаётся на месте, только меняется путь резолюции внутри `shared.tsx`).

## `TableSkeleton` (REQ-013.3)

- **Decision**: удалить экспорт и определение `TableSkeleton` (`shared.tsx:618`).
- **Rationale**: `grep -rn TableSkeleton src/ tests/` (замер 2026-07-21) — единственное вхождение во
  всём репозитории — само определение `export function TableSkeleton(...)`. Нет импортов ни в `src/`,
  ни в `tests/`. Комментарий в task-spec подтверждает происхождение: осиротел после снятия
  `isModalReady` в Фазе 6.

## Опциональная сверка мёртвых экспортов (User Story 3, REQ п.4)

- **Decision**: не заводить `knip`/`ts-prune` как зависимость (риск для `package.json`/lock вне
  периметра «низкий риск»); вместо этого — разовый ручной grep всех экспортов `shared.tsx` и `calc.ts`
  на потребителей в Phase Implement, после закрытия 20+`TableSkeleton`. Если найдётся ещё один
  очевидный мёртвый экспорт того же типа — удалить в этой же задаче; если найдётся крупный пласт —
  зафиксировать в `docs/refactoring-roadmap.md` заметкой, не расширяя объём.
- **Alternatives considered**: `npx knip` без добавления в `devDependencies` (разовый npx-запуск,
  ничего не пишет в `package.json`) — допустимо как альтернатива ручному grep, если время позволит;
  не блокирует DoD.

## Порядок правок (для tasks.md)

1. Закрыть 20 находок (правки в 5 файлах: `WholesaleTab.tsx`, `ContractTab.tsx`, `AgencyTab.tsx`,
   `documents.tsx`, `shared.tsx`) — **до** включения гейта, чтобы промежуточные коммиты не ловили
   red build случайно раньше времени (гейт включается один раз, когда 0 находок).
2. Grep + удалить `TableSkeleton`.
3. Включить гейт: `tsconfig.json` (`noUnusedLocals`/`noUnusedParameters: true`) +
   `eslint.config.js` (`@typescript-eslint/no-unused-vars: error` + `argsIgnorePattern`/
   `varsIgnorePattern: '^_'`).
4. Верификация: `tsc --noEmit` = 0; `npm run lint` = 0; временная намеренно неиспользуемая переменная
   без `_` → оба гейта её ловят → убрать тестовую переменную.
5. `npm test` (232), `git diff tests/golden/__snapshots__/` пуст.
6. Опциональная сверка экспортов (User Story 3) — best-effort, не блокирует DoD.
7. Обновить `docs/testing-baseline.md` (гейт включён) и статус-строку в `docs/refactoring-roadmap.md`.
