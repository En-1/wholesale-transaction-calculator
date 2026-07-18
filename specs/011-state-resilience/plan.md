# Implementation Plan: Состояние, поток данных, устойчивость (Фаза 5)

**Branch**: `011-state-resilience` (форк работает в `origin/main`; отдельная ветка не заводится — CLAUDE.md) | **Date**: 2026-07-18 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/011-state-resilience/spec.md`

## Summary

Убрать техдолг слоя **состояния/сети/доступа** без изменения расчёта (calc.ts заморожен, golden
байт-в-байт). Шесть частей: (A) единый `fetchAllSheets` в `shared.tsx` + ленивый терм-дефолт; (B) фабрика
`createDealStore<TRowInput>` — 3 стора становятся тонкими обёртками (поведение undo/redo/history/mass-action
дословно); (C) `persist` `migrate`+`partialize` — не персистить `past/future`, частичный `migrate`
(сохранить совместимую активную сделку), `pruneOrphans` осиротевших `rowInputs`; (D) хук `useDealActions` —
`handleResetAll` рефетчит справочники ВЕЗДЕ (решение №3); (E) SWR-устойчивость — `window`-focus revalidate
в `useEffect`, retry+backoff, `AbortController`, пер-лист диагностика; (F) tech-auth session-only
(`isTechAuth` вне persist) + форма вместо `window.prompt/alert`. Проверка — новые store/integration-тесты.

## Technical Context

**Language/Version**: TypeScript (strict), React 18 функциональный (Конституция §II)

**Primary Dependencies**: zustand (split + `persist` middleware), `sonner` (toast), `@headlessui/react`
(модалки — форма пароля по паттерну `GlobalConfirmProvider`), `@tanstack/react-table`. Новых нет.

**Storage**: `localStorage` через `zustand/persist` (4 стора: `wholesale-deal-cache`/`contract-deal-cache`/
`agency-deal-cache`/`app-cache`; + `wholesale-api-cache` не трогаем логически). Внешний источник данных —
Google Sheets API v4 (`fetchAllSheets`).

**Testing**: vitest + @testing-library/react; golden-master (`tests/golden`, заморожен) + новые
store/integration-тесты (`tests/unit`/`tests/integration`).

**Target Platform**: браузер (SPA), высокоплотный UI (`h-[97vh]`).

**Project Type**: single-project SPA; плоская структура (`App.tsx`, `shared.tsx`, `*Tab.tsx`,
`documents.tsx`, `calc.ts`).

**Performance Goals**: не деградировать; фабрика/хук не добавляют ре-рендеров (`pruneOrphans` возвращает
тот же state при отсутствии orphans; revalidate — фоновый).

**Constraints**: **golden байт-в-байт неизменен** (расчёт не трогаем); split-zustand сохранить; без
DOM-мутаций и `document`-слушателей/нативных диалогов; без новых зависимостей; без нового `eslint-disable`
(disable на `alert`/`prompt` СНЯТ).

**Scale/Scope**: ~6 частей, 4 стора, 3 вкладки; ~700–900 строк дубля целятся к снятию (общий ориентир
роадмапа; в этой фазе — каркас стора + resetAll + fetcher).

## Constitution Check

*GATE: перед Phase 0 и после Phase 1.*

- **I. Точность расчёта (NON-NEGOTIABLE)** — ✅ Расчёт НЕ трогаем; вся логика остаётся в `useMemo`/`calc.ts`;
  golden байт-в-байт (SC-001). `applyMassAction` переносится в фабрику ДОСЛОВНО (формула уже в `calc.ts`).
  Экран==документ не затрагивается. **Соблюдено.**
- **II. Фиксированный стек** — ✅ Только React функциональный + Tailwind + zustand split+persist + sonner +
  headlessui. **split-zustand сохранён** — фабрика возвращает 3 отдельных persisted-стора. Новых
  библиотек нет. **Соблюдено.**
- **III. Плоская архитектура + дисциплина React** — ✅ Новый код в `shared.tsx` (фабрика/хук/форма/фетчер);
  файлы не добавляются сверх плоского набора. Без DOM-мутаций. Ревалидация — `window`-focus **внутри
  `useEffect`** (жизненный цикл), НЕ `document.addEventListener` (ESLint запрещает именно `document.*`;
  REQ-5.5 прямо предписывает «не `document.addEventListener`»). Нативные `prompt/alert` → форма/`GlobalConfirm`.
  **Соблюдено** (см. research D5 — разбор запрета).
- **IV. Spec-driven** — ✅ Идём `/speckit-*`; артефакты создаются скиллами; перед MR — `/speckit-analyze`/
  `verify`/`review`. `task-spec` есть (`docs/phase-5-task-spec.md`). **Соблюдено.**
- **V. Безопасность/воспроизводимость** — ✅ `TECH_PASSWORD` — единственный источник (уже в `shared.tsx`,
  не добавляем новых секретов); форма пароля — штатный пользовательский UI (не автозаполнение агентом);
  session-only снижает поверхность доступа. Среда без изменений. **Соблюдено.**

**Вывод: нарушений нет. Complexity Tracking не требуется.**

Post-Phase-1 re-check: дизайн (research/data-model) не вводит новых нарушений — фабрика сохраняет split,
`window`-listener в `useEffect` lint-чист, форма пароля соответствует §III. **PASS.**

## Project Structure

### Documentation (this feature)

```text
specs/011-state-resilience/
├── plan.md              # этот файл
├── spec.md              # /speckit-specify
├── research.md          # Phase 0 (решения A–F + разбор запрета листенеров)
├── data-model.md        # Phase 1 (createDealStore/migrate/partialize/useDealActions/SheetsFetchError)
├── quickstart.md        # Phase 1 (порядок, гейты, новые тесты)
├── checklists/
│   └── requirements.md  # spec quality checklist (пройден)
└── tasks.md             # /speckit-tasks (следующий шаг)
```

### Source Code (repository root)

```text
src/
├── App.tsx          # [Δ] удалить копию fetchAllSheets → import из ./shared; SWR useEffect (window-focus,
│                    #     retry, AbortController); кнопка-замок → requestTechAccess (форма, без prompt/alert)
├── shared.tsx       # [Δ] createDealStore<TRowInput>; 3 стора-обёртки; migrate/partialize (×4);
│                    #     pruneOrphans; useDealActions; fetchAllSheets(signal) единый + SheetsFetchError;
│                    #     requestTechAccess + форма пароля; appStore.partialize (isTechAuth out)
├── WholesaleTab.tsx # [Δ] handleResetAll → useDealActions (рефетч ВЕЗДЕ); pruneOrphans effect; тонкий стор
├── ContractTab.tsx  # [Δ] handleResetAll → useDealActions; pruneOrphans effect
├── AgencyTab.tsx    # [Δ] handleResetAll → useDealActions; pruneOrphans effect
├── TechTab.tsx      # (не трогаем — только вход в него меняется во вход-пути)
├── calc.ts          # [=] НЕ ТРОГАЕМ (golden байт-в-байт)
└── documents.tsx    # [=] НЕ ТРОГАЕМ

tests/
├── unit/            # + deal-store-factory, persist-migrate, fetch-single-source, swr-resilience, tech-auth-session
├── integration/     # + reset-refetch (3 вкладки) — при необходимости рендер-тест
├── golden/          # НЕ меняется (инвариант SC-001)
└── helpers/         # переиспользуем resetStores/seedApiStore; при необходимости — helper на localStorage-seed
```

**Structure Decision**: Single-project SPA, плоская структура сохранена. Весь новый общий код — в
`shared.tsx` (Конституция §III). Тесты — в существующей раскладке `tests/` (golden не трогаем).

## Complexity Tracking

Не требуется — Constitution Check без нарушений.
