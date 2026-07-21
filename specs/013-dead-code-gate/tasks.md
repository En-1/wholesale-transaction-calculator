---

description: "Task list for feature implementation"
---

# Tasks: Дед-код гейт + чистка неиспользуемого (closeout-013)

**Input**: Design documents from `specs/013-dead-code-gate/`

**Prerequisites**: [plan.md](plan.md) (required), [spec.md](spec.md) (required for user stories),
[research.md](research.md), [quickstart.md](quickstart.md)

**Tests**: Не запрошены отдельно — единственный "тест" задачи это существующий golden-набор
(`npm test`, 232) + сами гейты (`tsc`/`eslint`), которые и являются предметом User Story 1. Отдельные
новые тестовые файлы не создаются.

**Organization**: Задачи сгруппированы по user story из spec.md. **Порядок фаз отражает зависимость,
не только приоритет**: US2 (чистка находок) должна закрыться **до** US1 (включение гейта) — иначе
включение `noUnusedLocals`/`noUnusedParameters`/`no-unused-vars` сразу красит билд (см. research.md
§«Порядок правок»). Обе — P1; US1 зависит от завершения US2.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: можно выполнять параллельно (разные файлы, нет зависимости от незавершённых задач)
- **[Story]**: US1 (гейт), US2 (чистка 20 + TableSkeleton), US3 (опц. сверка экспортов)

## Path Conventions

Single project: `src/`, `tests/` в корне репозитория (см. plan.md → Project Structure).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: зафиксировать нулевую точку замера перед правками (без изменения файлов)

- [x] T001 Подтвердить базовый замер: `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` из
      корня репозитория → ожидается ровно 20 ошибок (см. `research.md` §«Замер»); файлы не меняются,
      это контрольная точка "было" для сравнения "после".

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: общая инфраструктура, блокирующая все user story

Не требуется — нет новых зависимостей/схем/фреймворков; каждая user story работает напрямую с
существующими `tsconfig.json`/`eslint.config.js`/файлами `src/`. Переходим к Phase 3.

---

## Phase 3: User Story 2 - Мёртвый код из фаз 0–6 удалён без изменения поведения (Priority: P1)

**Goal**: закрыть все 20 замеренных находок (импорты/локали/параметры) + удалить мёртвый экспорт
`TableSkeleton` — без единого изменения в golden-снапшотах.

**Independent Test**: после задач ниже `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` (CLI
флаги, `tsconfig.json` пока не менялся) возвращает 0 ошибок; `grep -rn TableSkeleton src/ tests/`
пусто; `git diff tests/golden/__snapshots__/` пуст; `npm test` — 232 зелёных.

### Implementation for User Story 2

- [x] T002 [P] [US2] Удалить неиспользуемые импорты `type ExportRow`, `type ScoringRow`,
      `parseUserInputPercent` из импорт-блока в `src/WholesaleTab.tsx` (строки ~31, 33, 45) —
      остальные импорты того же блока не трогать.
- [x] T003 [P] [US2] Удалить неиспользуемые импорты `type ExportRow`, `type ScoringRow`,
      `parseUserInputPercent` из импорт-блока в `src/ContractTab.tsx` (строки ~30, 32, 43) и удалить
      мёртвый блок `const paymentScheduleTopContent = useMemo(() => {...}, [...]);` (строка ~635) —
      подтверждено единственным вхождением имени в файле (`grep -n paymentScheduleTopContent`).
- [x] T004 [P] [US2] В `src/AgencyTab.tsx`: удалить строку `import { Disclosure, DisclosureButton,
      DisclosurePanel } from '@headlessui/react';` (строка ~12, TS6192 — весь импорт неиспользуем),
      удалить неиспользуемые `type ExportRow`, `type ScoringRow`, `parseUserInputPercent` из
      соседнего импорт-блока (строки ~29, 31, 42; `parsePercent`/`isNotZeroGroup` в том же блоке
      **оставить** — используются в файле), удалить мёртвый блок `const paymentScheduleTopContent =
      useMemo(...)` (строка ~662).
- [x] T005 [P] [US2] В `src/documents.tsx`: убрать `dominantTerm` из деструктуризации параметра в
      трёх функциях — `downloadInternalApprovalXLSX` (~872), `downloadContractInternalApprovalXLSX`
      (~1230), `downloadAgencyInternalApprovalXLSX` (~1558); переименовать позиционный параметр
      `clientInn` → `_clientInn` (без удаления из сигнатуры и без изменения порядка) в
      `downloadContractPriceListXLSX` (~1166) и `downloadAgencyPriceListXLSX` (~1480) — вызовы в
      `src/ContractTab.tsx:816` и `src/AgencyTab.tsx:824` передают аргумент позиционно и не меняются.
- [x] T006 [P] [US2] В `src/shared.tsx`: удалить неиспользуемый импорт `FloatingFocusManager` из
      блока `@floating-ui/react` (строка ~44); удалить `parsePercent`, `isNotZeroGroup` из локального
      импорта `from './calc'` (строка ~64) — **не трогать** прямой ре-экспорт `export { parseNum,
      parsePercent, parseUserInputPercent, isNotZeroGroup } from './calc';` (строка ~2324), он
      резолвится независимо от локального импорта; удалить мёртвый экспорт `export function
      TableSkeleton({ rows = 5 }: { rows?: number }) {...}` целиком (строка ~618) — предварительно
      выполнить `grep -rn TableSkeleton src/ tests/` и убедиться, что совпадение только на
      определении.
- [x] T007 [US2] Верификация чистки (depends on: T002–T006): `npx tsc --noEmit --noUnusedLocals
      --noUnusedParameters` = 0 ошибок; `grep -rn TableSkeleton src/ tests/` пусто; `npm run
      typecheck:strict` (обычный, без флагов) = 0 ошибок (правки не должны ломать текущий строгий
      тайпчек); `npm run lint` = 0.
- [x] T008 [US2] Верификация неизменности расчёта (depends on: T007): `npm test` (232, все зелёные);
      `git diff tests/golden/__snapshots__/` — пуст. При любом расхождении — STOP, откатить
      последнюю правку и найти, какой удалённый код был живым.

**Checkpoint**: User Story 2 полностью закрыта и проверяема независимо — можно сдавать без
включённого гейта (US1), просто чистый код без гейта, если пойдёт по MVP-сценарию.

---

## Phase 4: User Story 1 - Гейт ловит неиспользуемый код при следующей правке (Priority: P1)

**Goal**: включить постоянный контроль неиспользуемого кода, чтобы будущие правки не накапливали
новый долг того же типа.

**Independent Test**: после задач ниже — намеренно добавленная неиспользуемая переменная без
префикса `_` ловится и `tsc --noEmit`, и `npm run lint`; переменная с префиксом `_` — не ловится.

**Depends on**: Phase 3 (US2) завершена — иначе включение гейта немедленно красит билд 20 старыми
находками.

### Implementation for User Story 1

- [x] T009 [US1] В `tsconfig.json` установить `"noUnusedLocals": true` и `"noUnusedParameters": true`
      (сейчас `false`/`false`) в `compilerOptions`.
- [x] T010 [US1] В `eslint.config.js` заменить `'no-unused-vars': 'off'` на
      `'@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern:
      '^_' }]` в блоке правил для `**/*.{ts,tsx}`; обновить соседний комментарий (строка ~56,
      «Базовый no-unused-vars шумит... строгость — за tsc (Фаза 5+)» — заменить на факт включения).
- [x] T011 [US1] Верификация после включения (depends on: T009, T010): `npm run typecheck:strict` = 0
      ошибок; `npm run lint` = 0 (`--max-warnings=0`); `npm test` = 232 зелёных (повторный прогон —
      подтвердить, что включение гейта само по себе не влияет на runtime-поведение).
- [x] T012 [US1] Ручная проверка, что гейт реально ловит (depends on: T011): временно добавить в
      любой файл `src/` неиспользуемую переменную без префикса `_` → убедиться, что и `npm run
      typecheck:strict`, и `npm run lint` завершаются ошибкой на этой строке; затем добавить
      переменную с префиксом `_` вместо неё → убедиться, что оба гейта зелёные; убрать тестовую
      переменную полностью, финальный прогон обоих гейтов — 0 ошибок.

**Checkpoint**: Гейт включён и подтверждённо работает; чистка (US2) + гейт (US1) вместе закрывают
REQ-013.1/013.2/013.3/013.4.

---

## Phase 5: User Story 3 - Разовая сверка мёртвых экспортов flat-файлов (Priority: P3, опционально)

**Goal**: разовая проверка, не осталось ли других мёртвых экспортов уровня модуля (аналогичных
`TableSkeleton`), которых `tsc`/`eslint` не видят (они ловят только импорты/локали/параметры внутри
файла, не факт использования экспорта снаружи).

**Independent Test**: короткая заметка/список найденного, без нового кода сверх очевидных удалений.

**Depends on**: Phase 3 (US2) — сверка имеет смысл после того, как `TableSkeleton` уже удалён как
эталонный пример; не блокирует Phase 4 (US1).

### Implementation for User Story 3

- [x] T013 [P] [US3] Разовая сверка экспортов `src/shared.tsx` и `src/calc.ts` на потребителей —
      либо `npx knip` (без добавления в `devDependencies`), либо ручной `grep -rn "export "
      src/shared.tsx src/calc.ts` + проверка каждого имени в остальных файлах `src/`/`tests/`.
      Выполнено: `npx knip` (разово) — 4 находки в `src/shared.tsx` (`TRANSITION_CLASSES`,
      `parseConstSheet`, `SheetTable`, `ConstSheet`), `src/calc.ts` — 0. `.claude/hooks/*.mjs`
      («unused files») — false positive, не потребитель `src/`.
- [x] T014 [US3] По результатам T013 (depends on: T013): очевидные мёртвые экспорты (без потребителей,
      аналогичные `TableSkeleton`) удалить в этой же задаче; если находится крупный пласт, требующий
      отдельного разбора — зафиксировать список в `docs/refactoring-roadmap.md` (новая заметка «Найдено
      при закрытии 013 — вне объёма») без удаления и без блокировки релиза.
      Выполнено: все 4 находки — очевидные (используются локально в файле, но не потребляются
      снаружи) → снят только `export`, объявления/поведение не менялись. Крупного пласта не найдено —
      заметка в roadmap не нужна.

**Checkpoint**: опциональный пункт закрыт или сознательно отложен с обоснованием — не блокирует DoD
основной задачи (REQ-013.1–013.4 уже закрыты Phase 3+4).

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: финальная сверка и обновление документации после того, как гейт включён и код чист

- [x] T015 Прогнать `quickstart.md` целиком (все команды из разделов «Автоматические проверки»,
      «Проверка, что гейт реально ловит», «Grep-проверки периметра») — все пункты выполнены.
- [x] T016 [P] Обновить `docs/testing-baseline.md`: зафиксировать, что `noUnusedLocals`/
      `noUnusedParameters` = `true`, `@typescript-eslint/no-unused-vars: error` с конвенцией
      `^_`-префикса включены (снять формулировку «отложено на Фазу 5+»).
- [x] T017 [P] Обновить `docs/refactoring-roadmap.md` §«Pre-release closeout»: отметить пункт 1
      (дед-код гейт, 013) закрытым со ссылкой на эту фичу.
- [x] T018 Запустить `/speckit-analyze` (согласованность spec/plan/tasks) — после T001–T017.
      Выполнено: 0 CRITICAL/HIGH, 0 нарушений конституции, покрытие 100% (8/8 FR, 5/5 SC); только
      3 LOW-замечания (не блокируют).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: без зависимостей — T001 можно выполнить сразу.
- **Foundational (Phase 2)**: пропущена (нет задач).
- **User Story 2 (Phase 3)**: зависит от T001 (нулевая точка для сравнения); T002–T006
  параллельны (разные файлы); T007 зависит от T002–T006; T008 зависит от T007.
- **User Story 1 (Phase 4)**: зависит от завершения Phase 3 (T008) — гейт включается только на чистом
  коде. T009/T010 параллельны между собой (разные файлы); T011 зависит от обоих; T012 зависит от T011.
- **User Story 3 (Phase 5)**: зависит от T008 (US2 завершена, `TableSkeleton` уже удалён как эталон);
  независима от Phase 4 — можно выполнять параллельно с US1.
- **Polish (Phase 6)**: зависит от завершения Phase 4 (US1 обязательна для DoD) и, по возможности,
  Phase 5 (US3 — но T014 допускает исход «отложено», не блокируя T015–T018).

### Parallel Opportunities

- T002, T003, T004, T005, T006 — разные файлы, можно выполнять параллельно (5 файлов одновременно).
- T009, T010 — разные файлы (`tsconfig.json`, `eslint.config.js`), параллельно.
- T013 (US3) может идти параллельно с T009–T012 (US1), так как это чтение/анализ, не блокирует гейт.
- T016, T017 — разные файлы документации, параллельно.

---

## Parallel Example: User Story 2 (Phase 3)

```bash
Task: "Удалить неиспользуемые импорты в src/WholesaleTab.tsx"
Task: "Удалить неиспользуемые импорты + мёртвый useMemo в src/ContractTab.tsx"
Task: "Удалить неиспользуемый import Disclosure* + импорты + мёртвый useMemo в src/AgencyTab.tsx"
Task: "Убрать dominantTerm/clientInn в src/documents.tsx"
Task: "Удалить FloatingFocusManager/parsePercent/isNotZeroGroup из импорта + TableSkeleton в src/shared.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 2 → User Story 1)

Порядок диктуется зависимостью, не только приоритетом: сначала закрыть находки (US2, Phase 3), затем
включить гейт на чистом коде (US1, Phase 4). Обе — MVP этой задачи; US3 (Phase 5) — опциональное
расширение, не входит в MVP.

1. Phase 1 (T001) — замер.
2. Phase 3 (US2, T002–T008) — чистка + проверка golden.
3. Phase 4 (US1, T009–T012) — включение гейта + проверка, что ловит.
4. **STOP и провалидировать**: `npm run typecheck:strict`/`lint`/`test` зелёные, `git diff` по golden
   пуст — это уже закрывает весь DoD задачи (REQ-013.1–013.4).
5. Phase 5 (US3, T013–T014) — опционально, best-effort.
6. Phase 6 (Polish, T015–T018) — документация + `/speckit-analyze`.

### Incremental Delivery

1. US2 (Phase 3) — самостоятельно проверяемо и сдаваемо (код чище, гейт пока не включён).
2. + US1 (Phase 4) — гейт включён, весь периметр закрыт.
3. + US3 (Phase 5) — опциональный бонус, не блокирует переход к `/speckit-analyze`/`/speckit-verify`/
   `/speckit-review`.

---

## Notes

- [P] задачи = разные файлы, нет зависимостей между собой.
- [Story] метка привязывает задачу к user story для трассировки REQ-013.1–013.4.
- После T008 (закрыта US2) уже можно прогнать `/speckit-verify` (`formula-verifier`) на промежуточном
  срезе, если требуется раннее подтверждение неизменности расчёта — но финальный прогон гейтов
  (`/speckit-analyze` → `/speckit-verify` → `/speckit-review`) — после T018.
- Коммитить после каждой завершённой фазы (или после логической группы T002–T006), а не после каждой
  отдельной задачи — соответствует конвенции проекта «частые и промежуточные коммиты» в форк `main`.
- Избегать: расширения объёма правок сверх найденных 20 + `TableSkeleton` (кроме явных находок T013,
  ограниченных «очевидным» по task-spec).
