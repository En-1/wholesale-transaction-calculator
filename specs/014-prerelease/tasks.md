---

description: "Task list for closeout-014-prerelease"
---

# Tasks: Closeout 014 — пред-релизные фиксы

**Input**: Design documents from `specs/014-prerelease/` (plan.md, spec.md, research.md, quickstart.md)

**Prerequisites**: `docs/closeout-014-prerelease-task-spec.md`, `specs/014-prerelease/plan.md`

**Tests**: часть A правит существующий тест (test-only); часть B не требует новых тестов (golden
покрывает регрессию через существующие снапшоты); часть C — процессные гейты, не код.

**Organization**: три пользовательские истории = три части (A/B/C) из task-spec, каждая — свой
под-коммит, независимо тестируема.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

**Purpose**: фича уже открыта `/speckit-specify` (`specs/014-prerelease/`, `.specify/feature.json`) —
хук `guard-src.mjs` разблокирован для правок `src/`. Дополнительной инициализации не требуется.

- [x] T001 Убедиться, что `.specify/feature.json` указывает на `specs/014-prerelease` (уже сделано на
  этапе `/speckit-specify`) — сверить перед первой правкой `src/`.

---

## Phase 2: Foundational

_Общей блокирующей инфраструктуры нет — все три истории независимы и правят разные файлы/зоны кода._

---

## Phase 3: User Story 1 - Стабильный CI-гейт (Priority: P1)

**Goal**: тест «дубль fetchAllSheets удалён из App.tsx» проходит стабильно под нагрузкой, без ложных
таймаутов.

**Independent Test**: `npm test -- --run tests/unit/fetch-single-source.test.ts`, повторить 2–3 раза
подряд — стабильно зелёный.

### Implementation for User Story 1

- [x] T002 [US1] В `tests/unit/fetch-single-source.test.ts` (тест «дубль fetchAllSheets удалён из
  App.tsx», `~:54`) добавить 3-й аргумент `it(..., async () => {...}, 20000)` — per-test timeout
  20000 мс. Test-only, поведение кода не меняется.
- [x] T003 [US1] Прогнать `npm test -- --run tests/unit/fetch-single-source.test.ts` минимум 2 раза
  подряд, убедиться в стабильном зелёном результате. Если тест всё ещё нестабилен на 20000 мс —
  зафиксировать допустимое отклонение из task-spec (заменить на статический анализ исходника) как
  отдельную под-задачу и задокументировать в `specs/014-prerelease/research.md`.

**Checkpoint**: Часть A завершена — можно закоммитить отдельно (`git add tests/unit/fetch-single-source.test.ts`).

---

## Phase 4: User Story 2 - Обезличенный PDF-прайс (Priority: P1)

**Goal**: PDF-прайс-лист (Опт/Подряд/Агент) не содержит полей «Клиент»/«ИНН»; Спецификация/
Внутреннее согласование/XLSX — без изменений.

**Independent Test**: сгенерировать PDF-прайс на каждой из трёх вкладок — полей нет; сгенерировать
Спецификацию/XLSX на тех же вкладках — не изменились.

### Implementation for User Story 2

- [x] T004 [P] [US2] В `src/documents.tsx`, компонент `PriceListPDF` (`:239–262`) — удалить блок
  рендера Клиент/ИНН (`~:256–262`) и props `clientName`/`clientInn` из деструктуризации и типа пропсов
  (`:239`, `:243–244`).
- [x] T005 [US2] В `src/documents.tsx`, функция `downloadPriceListPDF` (`:640–641`) — убрать хардкод
  `clientName="" clientInn=""` из JSX-вызова `<PriceListPDF .../>`. Зависит от T004 (тот же компонент).
  Сигнатура самой функции `downloadPriceListPDF` уже не принимает `clientName`/`clientInn` как
  параметры — `WholesaleTab.tsx` не меняется.
- [x] T006 [P] [US2] В `src/documents.tsx`, компонент `ContractPriceListPDF` (`:418–439`) — удалить
  блок рендера Клиент/ИНН и props `clientName`/`clientInn` из деструктуризации и типа пропсов
  (`:418`, `:421–422`).
- [x] T007 [US2] В `src/documents.tsx`, функция `downloadContractPriceListPDF` (`:1043–1044`) — убрать
  параметры `clientName`/`clientInn` из сигнатуры функции и из JSX-вызова `<ContractPriceListPDF .../>`.
  Зависит от T006 (тот же компонент).
- [x] T008 [US2] В `src/ContractTab.tsx` (`:757`) — убрать аргументы `clientName`/`clientInn` из
  вызова `downloadContractPriceListPDF(...)`. Зависит от T007 (меняется сигнатура вызываемой функции).
- [x] T009 [P] [US2] В `src/documents.tsx`, компонент `AgencyPriceListPDF` (`:555–578`) — удалить блок
  рендера Клиент/ИНН и props `clientName`/`clientInn` из деструктуризации и типа пропсов
  (`:555`, `:559–560`).
- [x] T010 [US2] В `src/documents.tsx`, функция `downloadAgencyPriceListPDF` (`:1398–1399`) — убрать
  параметры `clientName`/`clientInn` из сигнатуры функции и из JSX-вызова `<AgencyPriceListPDF .../>`.
  Зависит от T009 (тот же компонент).
- [x] T011 [US2] В `src/AgencyTab.tsx` (`:778`) — убрать аргументы `clientName`/`clientInn` из вызова
  `downloadAgencyPriceListPDF(...)`. Зависит от T010 (меняется сигнатура вызываемой функции).
- [x] T012 [US2] Прогнать `npm run typecheck:strict` и `npm run lint` — убедиться в 0 ошибках (нет
  неиспользуемых `clientName`/`clientInn`, гейт `noUnusedParameters` из фичи 013 зелёный). Зависит от
  T004–T011.
- [x] T013 [US2] Обновить golden-снапшоты Contract/Agency price-list (`npm test -- --run` перегенерит
  затронутые `tests/golden/__snapshots__/`, если тесты используют `toMatchSnapshot`) и свериться, что
  `git diff tests/golden/__snapshots__/` затрагивает ТОЛЬКО Contract/Agency price-list
  document-payload; Опт-прайс, `dealCalculations`/`edge-cases`/`reverse-margin` — байт-в-байт. Зависит
  от T004–T011.
- [x] T014 [US2] Ручная/визуальная проверка по `quickstart.md` §«Часть B» — grep-проверка
  `src/documents.tsx` на отсутствие `clientName`/`clientInn` вне Specification/XLSX-обвязки; при
  возможности — сгенерировать PDF на всех трёх вкладках в браузере и визуально подтвердить отсутствие
  полей. Зависит от T004–T013.

**Checkpoint**: Часть B завершена — можно закоммитить отдельно (`git add src/documents.tsx
src/ContractTab.tsx src/AgencyTab.tsx tests/golden/__snapshots__/...`).

---

## Phase 5: User Story 3 - Пройденные кодовые гейты перед релизом (Priority: P2)

**Goal**: `/speckit-verify` и `/speckit-review` пройдены с покрытием diff от конца фичи 012 (закрывает
пропущенные гейты 013 и покрывает 014).

**Independent Test**: оба гейта возвращают PASS на диапазоне `git diff <012-tip>..HEAD`.

### Implementation for User Story 3

- [x] T015 [US3] Определить SHA конца фичи 012-frontend-perf (`git log --oneline
  specs/012-frontend-perf` или по коммиту с соответствующим сообщением) для диапазона diff.
- [x] T016 [US3] Запустить `/speckit-analyze` для фичи 014 (согласованность spec/plan/tasks).
- [x] T017 [US3] Запустить `/speckit-verify` (субагент `formula-verifier`, Opus) с покрытием
  `git diff <012-tip>..HEAD` — получить вердикт и трассу REQ→код→проверка. Зависит от T002–T014
  (правки частей A/B должны быть завершены, чтобы diff был финальным).
- [x] T018 [US3] Запустить `/speckit-review` (субагент `code-reviewer`, Opus) на том же диапазоне —
  получить вердикт без незакрытых must-fix. Зависит от T017.
- [x] T019 [US3] Обновить `docs/release-readiness.md` — снять блокеры #1 (flaky), #2 (гейты 013), #3
  (Клиент/ИНН в PDF); зафиксировать вердикты `formula-verifier`/`code-reviewer` в разделе
  «Трассировка/артефакты». Зависит от T017, T018.

**Checkpoint**: Все три истории завершены — фича 014 готова к финальной сверке DoD.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [x] T020 Полный прогон DoD: `npm run typecheck:strict && npm run lint && npm test -- --run && npm
  run build` — все зелёные.
- [x] T021 Финальная сверка `git diff tests/golden/__snapshots__/` — изменения только в Contract/
  Agency price-list document-payload; любой иной сдвиг — STOP и эскалация.
- [x] T022 Прогнать `quickstart.md` целиком (части A/B/C) как финальную валидацию.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: тривиален, уже выполнен `/speckit-specify`.
- **User Story 1 (Phase 3)**: независима, можно начинать сразу.
- **User Story 2 (Phase 4)**: независима от US1, можно начинать сразу и параллельно.
- **User Story 3 (Phase 5)**: логически зависит от завершения US1+US2 (гейты должны покрывать
  финальный diff), но сам запуск гейтов — отдельный под-коммит/шаг после T002–T014.
- **Polish (Phase 6)**: после всех трёх историй.

### Within User Story 2 (самая крупная часть)

- Три компонента (`PriceListPDF`/`ContractPriceListPDF`/`AgencyPriceListPDF`, T004/T006/T009) —
  независимы между собой (разные секции одного файла, не конфликтуют по логике) → `[P]`.
- Правка `download*`-функции для каждого прайса (T005/T007/T010) зависит от правки «своего» компонента.
- Правка вызова во вкладке (T008/T011) зависит от правки «своей» `download*`-функции.
- T012–T014 (проверки) — после всех правок кода.

### Parallel Opportunities

- T004, T006, T009 (три независимых компонента в `documents.tsx`) можно править параллельно (разные
  под-агенты/итерации), но правки в одном файле — на практике удобнее последовательно во избежание
  конфликтов правок одного файла.
- User Story 1 (T002–T003) и User Story 2 (T004–T014) не пересекаются по файлам — можно вести
  параллельно.

---

## Implementation Strategy

### Под-коммит на часть (по task-spec)

1. Часть A (US1, T002–T003) → под-коммит.
2. Часть B (US2, T004–T014) → под-коммит.
3. Часть C (US3, T015–T019) → фиксация гейтов, обновление release-readiness → под-коммит (доки).
4. Polish (T020–T022) → финальная сверка перед сдачей фичи.

---

## Notes

- Части A/B — код (`src/`, `tests/`); гейт `guard-src.mjs` уже разблокирован фичей 014.
- Часть C — не код, а процесс: субагенты `formula-verifier`/`code-reviewer` не редактируют файлы.
- Коммитить по частям (`git add <конкретные файлы>`), не `git add -A`.
