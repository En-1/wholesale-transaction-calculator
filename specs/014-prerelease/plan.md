# Implementation Plan: Closeout 014 — пред-релизные фиксы

**Branch**: `014-prerelease` (форк `origin/main`, без отдельной git-ветки — см. CLAUDE.md)
| **Date**: 2026-07-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/014-prerelease/spec.md`

## Summary

Три независимые правки под-коммитами: (A) `[=]` per-test timeout 20000 мс для теста
«дубль fetchAllSheets удалён из App.tsx» (`tests/unit/fetch-single-source.test.ts:~54`) — устраняет
таймаут-flake от медленного `import('../../src/App')` под нагрузкой; (B) `[Δ]` убрать поля
Клиент/ИНН из трёх PDF-прайс-листов (`PriceListPDF`, `ContractPriceListPDF`, `AgencyPriceListPDF` в
`documents.tsx`) вместе с параметрами по всей цепочке вызовов (компонент → `download*PDF` →
вызов во вкладке), выравнивая PDF с уже обезличенным XLSX-прайсом; (C) `[процесс]` прогнать
`/speckit-verify` + `/speckit-review` с покрытием diff от конца фичи 012 — закрывает пропущенные
гейты 013 заодно с 014. Расчётная логика (`src/calc.ts` и формулы во вкладках) не затрагивается.

## Technical Context

**Language/Version**: TypeScript 5.x (strict), React 18.3, ES2022 — без изменений.

**Primary Dependencies**: без новых зависимостей; `@react-pdf/renderer` (уже используется в
`documents.tsx`) — сигнатуры компонентов PDF правятся, библиотека не меняется.

**Storage**: N/A.

**Testing**: `vitest` (232 теста: `tests/unit` + `tests/golden`), `tsc --noEmit`
(`typecheck:strict`), `eslint . --max-warnings=0` (`lint`) — существующие npm-скрипты, без изменений
конфигурации (гейт `noUnusedParameters`/`no-unused-vars` уже включён фичей 013).

**Target Platform**: браузер (Vite SPA) — без изменений.

**Project Type**: Single-page web app, плоская структура `src/` (конституция §III) — без изменений.

**Performance Goals**: N/A (closeout: тест-инфраструктура + удаление полей документа).

**Constraints**: Смешанное `[=]`/`[Δ]` — часть A и C behavior-preserving (golden-diff пуст); часть B
меняет вывод ТОЛЬКО Contract/Agency/Wholesale price-list PDF (убираются Клиент/ИНН); всё прочее —
байт-в-байт. Параметры снимаются по всей цепочке вызовов, а не только в точке рендера (иначе гейт
`noUnusedParameters` из фичи 013 красит проверку).

**Scale/Scope**: 1 тестовый файл (`tests/unit/fetch-single-source.test.ts`) + 1 файл документов
(`src/documents.tsx`: 3 компонента + 3 `download*PDF`-функции) + 2 файла вкладок (`ContractTab.tsx`,
`AgencyTab.tsx` — правка вызова; `WholesaleTab.tsx` не меняется, там clientName/clientInn в вызов уже
не передаются) + golden-снапшоты Contract/Agency price-list (`tests/golden/__snapshots__/`).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Принцип I (точность расчёта)** — PASS. Ни часть A (тестовая инфраструктура), ни часть B (удаление
  двух неформульных текстовых полей из документа) не касаются `useMemo`-расчёта или `calc.ts`.
  Требование «экран == документ» не нарушается: поля Клиент/ИНН не выводятся на экране калькулятора
  как часть расчёта — это были документ-специфичные поля, уже отсутствующие в XLSX-аналоге.
- **Принцип II (фиксированный стек)** — PASS. Новые зависимости не вводятся.
- **Принцип III (плоская архитектура)** — PASS. Новые файлы не создаются; правки — точечные
  удаления в существующих flat-файлах (`documents.tsx`, `ContractTab.tsx`, `AgencyTab.tsx`) и в тесте.
- **Принцип IV (spec-driven поток)** — PASS. Проводится через `spec.md` → `plan.md` → `tasks.md` →
  `/speckit-implement` → `/speckit-analyze` → `/speckit-verify` → `/speckit-review`, с явным
  task-spec (`docs/closeout-014-prerelease-task-spec.md`) перед правкой `src/`.
- **Принцип V (безопасность/воспроизводимость)** — PASS. Секреты не затрагиваются; `secret-scan.mjs`
  продолжает действовать; окружение не меняется.

Нарушений нет → Complexity Tracking не заполняется.

## Project Structure

### Documentation (this feature)

```text
specs/014-prerelease/
├── plan.md              # этот файл
├── research.md          # Phase 0 — обзор мест правки + допустимое отклонение по части A
├── quickstart.md        # Phase 1 — как проверить фикс локально (3 части)
└── tasks.md             # Phase 2 (/speckit-tasks) — НЕ создаётся этой командой
```

`data-model.md` и `contracts/` не создаются: фича не вводит новые сущности данных и не меняет внешние
интерфейсы (API); единственный «контракт», который меняется — состав полей PDF-документа, он
описан в research.md/data-model не требуется отдельно.

### Source Code (repository root)

```text
tests/unit/fetch-single-source.test.ts  # часть A: it(..., async () => {...}, 20000) на тесте ~:54

src/documents.tsx                        # часть B:
├── PriceListPDF (:239–262)              #   удалить блок рендера Клиент/ИНН + props clientName/clientInn
├── downloadPriceListPDF (:640–641)      #   убрать хардкод clientName=""/clientInn="" из JSX
├── ContractPriceListPDF (:418–439)      #   удалить блок + props clientName/clientInn
├── downloadContractPriceListPDF (:1043) #   убрать параметры clientName/clientInn из сигнатуры и JSX
├── AgencyPriceListPDF (:555–578)        #   удалить блок + props clientName/clientInn
└── downloadAgencyPriceListPDF (:1398)   #   убрать параметры clientName/clientInn из сигнатуры и JSX

src/ContractTab.tsx (:757)   # часть B: вызов downloadContractPriceListPDF — убрать clientName/clientInn
src/AgencyTab.tsx (:778)     # часть B: вызов downloadAgencyPriceListPDF — убрать clientName/clientInn
# src/WholesaleTab.tsx (:908) — НЕ меняется: вызов downloadPriceListPDF уже не передаёт clientName/clientInn

tests/golden/__snapshots__/  # обновить только Contract/Agency price-list document-payload снапшоты

# НЕ ТРОГАТЬ:
# SpecificationPDF/ContractSpecificationPDF/AgencySpecificationPDF (:104, :309, :478)
# InternalApproval* (App.tsx)
# downloadSpecificationXLSX/downloadContractSpecificationXLSX/downloadAgencySpecificationXLSX
# downloadContractPriceListXLSX/downloadAgencyPriceListXLSX (клиент/ИНН там легитимны)
```

**Structure Decision**: Single-project (плоская `src/`, конституция §III) — не меняется. Правки — точечные
удаления внутри существующих flat-файлов и одного теста; новых файлов не создаётся.

## Complexity Tracking

_Нарушений Constitution Check нет — таблица не заполняется._
