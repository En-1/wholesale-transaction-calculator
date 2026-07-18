---
description: "Task list — Фаза 5: состояние, поток данных, устойчивость (011-state-resilience)"
---

# Tasks: Состояние, поток данных, устойчивость (Фаза 5)

**Input**: `specs/011-state-resilience/` (spec.md, plan.md, research.md, data-model.md, quickstart.md)

**Организация**: по **частям A–F** (порядок задаётся ЗАВИСИМОСТЯМИ, не приоритетом US). Каждая часть —
**отдельный под-коммит** в форк `origin/main`. Маппинг часть↔US↔REQ:

| Часть | US | REQ | Модель |
|---|---|---|---|
| A. Единый `fetchAllSheets` + ленивый терм | US5 | REQ-5.3 | Opus/high |
| B. Фабрика `createDealStore` | US6 | REQ-5.1 | Opus/high |
| C. `migrate`+`partialize`+`pruneOrphans` | US1 | REQ-5.2 | Opus/high |
| D. `useDealActions.handleResetAll` рефетч везде | US2 | REQ-5.4 | Opus/high |
| ⏸️ E. SWR-устойчивость | US3 | REQ-5.5 | Sonnet/medium |
| ⏸️ F. tech-auth session-only | US4 | REQ-5.6 | Sonnet/medium |

**Инвариант всей фазы (SC-001)**: `git diff tests/golden/__snapshots__/` — **ПУСТ**. Проверять после
КАЖДОЙ части. Если поехал — задели расчёт → STOP.

**Формат**: `[ID] [P?] [Story] Описание (путь)`. `[P]` = можно параллельно (разные файлы, нет
зависимости от незавершённого).

---

## Phase 1: Setup (общая инфраструктура)

**Purpose**: зафиксировать зелёный baseline перед правками.

- [ ] T001 Зафиксировать зелёный baseline: `npm run typecheck:strict`, `npm run lint`, `npm test`, `npm run test:golden` — все зелёные; `git status tests/golden/__snapshots__/` чист. Записать число golden-тестов (21) как контроль.
- [ ] T002 [P] Добавить helper `tests/helpers/seedLocalStorage.ts` — сериализовать persist-снимок стора в `localStorage` под ключом (`wholesale-deal-cache` и др.) в форме `{ state, version }` для тестов гидрации/миграции.

---

## Phase 2: Foundational — Часть A (единый `fetchAllSheets` + ленивый терм) — US5 / REQ-5.3

**Goal**: одна реализация загрузчика в `shared.tsx`; `App` импортирует; загрузчик не знает про deal-стор;
терм-дефолт ленивый. **Foundation для D (рефетч) и E (SWR).**

**Independent test**: `grep` находит одно определение `fetchAllSheets`; фетчер не пишет `globalPaymentTerm`;
терм во вкладке = `terms[0]` при пустом `globalPaymentTerm`.

- [ ] T003 [US5] Убрать инициализацию `globalPaymentTerm` из `fetchAllSheets` в `src/shared.tsx` (удалить `setGlobalPaymentTerm`/`firstTerm`-блок и импорт-связанность с `useWholesaleStore`); функция остаётся «всегда throw».
- [ ] T004 [US5] Удалить копию `fetchAllSheets` из `src/App.tsx`; импортировать `fetchAllSheets` из `./shared`; на mount обернуть в локальный `catch` (проглатывание, работа на кэше) — семантика ошибок единая.
- [ ] T005 [US5] Проверить ленивый терм-дефолт во вкладках (`WholesaleTab.tsx:225`, `AgencyTab.tsx:254`): `activeGlobalTerm = globalPaymentTerm || terms[0]['Условия']` — убедиться, что значение не изменилось (то же `terms[0]`); при необходимости вынести в `useMemo`.
- [ ] T006 [P] [US5] Тест `tests/unit/fetch-single-source.test.ts`: (а) один экспорт `fetchAllSheets`; (б) после успешного `fetchAllSheets` (мок `fetch`) `useWholesaleStore.globalPaymentTerm` НЕ записан (остаётся `''`); (в) выбор терма во вкладке даёт `terms[0]`.
- [ ] T007 [US5] Гейт части A: `typecheck:strict`/`lint`/`test` зелёные; **`git diff golden` пуст**; под-коммит `refactor(011-A): единый fetchAllSheets в shared, ленивый терм`.

---

## Phase 3: Часть B — Фабрика `createDealStore<TRowInput>` — US6 / REQ-5.1

**Goal**: общий каркас deal-стора в одной фабрике; 3 стора — тонкие обёртки; поведение
undo/redo/history/mass-action ДОСЛОВНО; split-zustand+persist сохранены.

**Independent test**: 3 стора построены через `createDealStore`; `grep` не находит 3 копий
undo/redo/pushHistory; golden `reverse-margin` зелёный бит-в-бит; store-тесты undo/redo/history зелёные.

- [ ] T008 [US6] Спроектировать и реализовать `createDealStore<TRowInput>(config)` в `src/shared.tsx` (см. data-model §1): каркас `past/future`, `pushHistory/undo/redo`, `applyGlobalMass`, `setRowInput(s)`, `resetDeal/resetFilters`, `pruneOrphans`, приём `applyMassAction`/`dealDefaults`/`filterDefaults`/`persistName`/`persistVersion`/`makeDefaultInput`/`rowInputsKey`. Вернуть `create(persist(...))`.
- [ ] T009 [US6] Переписать `useWholesaleStore` как тонкую обёртку над `createDealStore` (`rowInputsKey:'rowInputs'`, `persistName:'wholesale-deal-cache'`, `persistVersion:2`); перенести `applyMassAction` ДОСЛОВНО; сохранить вкладко-специфичные сеттеры/поля. Публичная сигнатура `WholesaleStoreState` неизменна.
- [ ] T010 [US6] Переписать `useContractStore` через `createDealStore` (`contractRowInputs`, `contract-deal-cache`, `v1`); добавить `applyGlobalLoss` и `setPriceType` (чистка `customLoss`) в обёртке; `applyMassAction` дословно.
- [ ] T011 [US6] Переписать `useAgencyStore` через `createDealStore` (`agencyRowInputs`, `agency-deal-cache`, `v1`); обёртка: `applyGlobalLoss`, `setPriceType` (+`goldPrice=calculateGoldPrice`), `setGoldPrice`; `applyMassAction` дословно (фолбэк НДС `getNds` сохранён).
- [ ] T012 [P] [US6] Тест `tests/unit/deal-store-factory.test.ts`: для 3 сторов — `pushHistory→undo→redo` восстанавливает rowInputs; `applyGlobalMass` пишет `massPlan` и толкает историю; `slice(-50)` соблюдается; дефолт `TRowInput` корректен на каждом сторе.
- [ ] T013 [US6] Гейт части B: **`npm run test:golden` бит-в-бит (особенно `reverse-margin`)**; `git diff golden` пуст; `typecheck:strict`/`lint`/`test` зелёные; `grep` подтверждает единый каркас. Под-коммит `refactor(011-B): фабрика createDealStore, 3 стора-обёртки`.

---

## Phase 4: Часть C — `migrate`+`partialize`+`pruneOrphans` — US1 / REQ-5.2

**Goal**: `past/future` не персистятся; частичный `migrate` (сохранить совместимую активную сделку);
осиротевшие `rowInputs` отбрасываются; `appStore.partialize` (готовит F: `isTechAuth` out).

**Independent test**: гидрация старой `version`/orphan-ключей → `past/future` пусты, сделка жива, orphans
убраны; расчёт на фикстуре не ломается.

- [ ] T014 [US1] В `createDealStore` добавить `partialize` (исключить `past`/`future`) и `migrate` (частичный: при несовпадении версии сбросить несовместимое к дефолтам, сохранить `rowInputs`-карту если форма совместима; всегда `past:[] future:[]`) — параметры прокинуть из обёрток (`src/shared.tsx`).
- [ ] T015 [US1] Реализовать `pruneOrphans(validRowIds)` в фабрике (удалить ключи вне множества; вернуть тот же state, если нечего удалять) — `src/shared.tsx`.
- [ ] T016 [US1] Добавить `partialize` в `useAppStore` (персистить только `activeTab`/`clientName`/`clientInn`; `isTechAuth` ИСКЛЮЧЁН — session-only, задел F) — `src/shared.tsx`.
- [ ] T017 [US1] Подключить orphan-прунинг во вкладках: `useEffect` (once, ref-guard, `calculatorRows.length>0`) → `useXStore.getState().pruneOrphans(calculatorRows.map(r=>r.id))` в `WholesaleTab.tsx`/`ContractTab.tsx`/`AgencyTab.tsx`.
- [ ] T018 [P] [US1] Тест `tests/unit/persist-migrate.test.ts`: (а) seed старой `version` → после гидрации `past/future=[]`, `rowInputs` жив; (б) `partialize` не содержит `past/future` (сериализация); (в) `pruneOrphans` убирает чужие ключи, оставляет валидные, no-op при отсутствии orphans; (г) `appStore` persist без `isTechAuth`.
- [ ] T019 [US1] Гейт части C: `typecheck:strict`/`lint`/`test` зелёные; `git diff golden` пуст. Под-коммит `refactor(011-C): persist migrate+partialize, pruneOrphans`.

---

## Phase 5: Часть D — `useDealActions.handleResetAll` рефетч везде — US2 / REQ-5.4

**Goal**: общий `handleResetAll` рефетчит `fetchAllSheets` во ВСЕХ трёх вкладках (решение №3); Опт больше
не исключение; профиль затирается (намеренно). Зависит от A (fetcher).

**Independent test**: reset → `fetchAllSheets` вызван на Опт/Подряд/Агент; профиль/сделка очищены; отмена
диалога — no-op.

- [ ] T020 [US2] Реализовать хук `useDealActions({store, table, resetProfile, extras})` в `src/shared.tsx` (data-model §4): `handleResetAll` = `confirmDialog` → `startTransition(reset...)` → `toast.promise(fetchAllSheets(),…)`; `useCallback`; чтение через `getState`.
- [ ] T021 [US2] Подключить `useDealActions` в `WholesaleTab.tsx`: заменить локальный `handleResetAll` (сейчас БЕЗ рефетча) — добавить рефетч; `extras.reset` = `setGlobalMass('')`.
- [ ] T022 [US2] Подключить в `ContractTab.tsx` и `AgencyTab.tsx`: заменить локальные `handleResetAll`; `extras.reset` = `setGlobalMass('')`+`setMassActionLoss('')`; поведение эквивалентно прежнему (они уже рефетчат).
- [ ] T023 [P] [US2] Тест `tests/integration/reset-refetch.test.tsx` (или unit с мок-`fetchAllSheets`): подтвердить рендер-вызов `handleResetAll` на 3 вкладках → `fetchAllSheets` вызван; профиль (`clientName/clientInn`) и сделка (`rowInputs`) очищены; при `confirmDialog=false` — ничего не тронуто.
- [ ] T024 [US2] Гейт части D: `typecheck:strict`/`lint`/`test` зелёные; `git diff golden` пуст. Под-коммит `refactor(011-D): useDealActions, reset рефетчит справочники везде`.

---

## ⏸️ ПЕРЕКЛЮЧЕНИЕ МОДЕЛИ: попросить человека `/model → Sonnet/medium` (части E–F механические)

---

## Phase 6: Часть E — SWR-устойчивость — US3 / REQ-5.5

**Goal**: ревалидация по фокусу (`window`-focus в `useEffect`, не `document.addEventListener`); один
retry+backoff; `AbortController` в cleanup; пер-лист диагностика (`{sheet,status}`) вместо `every(res.ok)`.

**Independent test**: retry (fail→ok → загрузка); abort (unmount → нет setState); ошибка содержит
`{sheet,status}`.

- [ ] T025 [US3] Ввести `SheetsFetchError` (поле `failed:{sheet,status}[]`) в `src/shared.tsx`; заменить `responses.every(res.ok)` на сбор `failed` по листам; тост/лог перечисляет проблемные листы.
- [ ] T026 [US3] Добавить `signal?: AbortSignal` в `fetchAllSheets` и прокинуть в каждый `fetch(url,{signal})`; `AbortError` не показывать как сетевую ошибку (`src/shared.tsx`).
- [ ] T027 [US3] Добавить один retry с backoff (`BACKOFF_MS`) в загрузчик при сетевой ошибке (не при non-OK листах); при повторном провале — обычная ветка ошибки (`src/shared.tsx`).
- [ ] T028 [US3] В `src/App.tsx`: `useEffect` — `AbortController` + фоновый `fetchAllSheets(signal)`; `window.addEventListener('focus', revalidate)` + cleanup `removeEventListener`+`controller.abort()`. НЕ `document.addEventListener`. Без нового `eslint-disable`.
- [ ] T029 [P] [US3] Тест `tests/unit/swr-resilience.test.ts`: (а) первый `fetch` reject → второй ok → `setApiData` вызван (retry); (б) `AbortController.abort()` → нет `setApiData` после отмены; (в) один лист non-OK → выброшен `SheetsFetchError` с `{sheet,status}`.
- [ ] T030 [US3] Гейт части E: `typecheck:strict`/`lint`/`test` зелёные (lint без новых disable); `git diff golden` пуст. Под-коммит `refactor(011-E): SWR retry/abort/focus-revalidate/пер-лист диагностика`.

---

## Phase 7: Часть F — tech-auth session-only + форма входа — US4 / REQ-5.6

**Goal**: `isTechAuth` не персистится (session-only, уже вынесен в T016); единый вход через форму/
`GlobalConfirm` вместо `window.prompt/alert`; снять `eslint-disable no-restricted-globals`.

**Independent test**: после reload `isTechAuth=false`; `grep window.prompt|alert(` в `App.tsx` = 0;
`lint` без disable на prompt/alert.

- [ ] T031 [US4] Реализовать форму ввода пароля тех-доступа в `src/shared.tsx` (модалка @headlessui по паттерну `GlobalConfirmProvider`, поле `type=password`) + хелпер `requestTechAccess()` (единый путь входа; источник пароля — `TECH_PASSWORD`; неверный → inline/`toast.error`, не `alert`).
- [ ] T032 [US4] В `src/App.tsx` заменить кнопку-замок: `window.prompt`/`alert` → `requestTechAccess()`; удалить `eslint-disable no-restricted-globals -- Фаза 5` (`App.tsx:100`) и `window.prompt`.
- [ ] T033 [US4] Смонтировать провайдер формы пароля (если отдельный) рядом с `GlobalConfirmProvider` в `App.tsx`.
- [ ] T034 [P] [US4] Тест `tests/unit/tech-auth-session.test.ts`: `setState({isTechAuth:true})` → сериализованный `app-cache` persist НЕ содержит `isTechAuth` → после ре-гидрации `false`. Grep-проверка отсутствия `window.prompt|alert(` в `src/App.tsx`.
- [ ] T035 [US4] Гейт части F: `typecheck:strict`/`lint` (disable снят, 0 нарушений) `/test` зелёные; `git diff golden` пуст. Под-коммит `refactor(011-F): tech-auth session-only, форма входа без prompt/alert`.

---

## Phase 8: Polish & гейты перед MR (на Opus, пин)

- [ ] T036 Обновить `docs/refactoring-roadmap.md` — отметить Фазу 5 закрытой (статус, дата, фича 011, коммиты, гейты PASS).
- [ ] T037 `/speckit-analyze` — согласованность spec↔plan↔tasks; устранить рассинхроны.
- [ ] T038 `/speckit-verify` (formula-verifier) — подтвердить НЕИЗМЕННОСТЬ расчёта (golden байт-в-байт; расчёт не тронут).
- [ ] T039 `/speckit-review` (code-reviewer) — стек/split-zustand/DOM/листенеры/секреты; устранить must-fix.
- [ ] T040 Финал: все гейты зелёные; `git diff tests/golden/__snapshots__/` ПУСТ; сводка трассы REQ→код→проверка.

---

## Зависимости и порядок

```text
Setup (T001–T002)
  → A (T003–T007)  [foundation: fetcher]
      → B (T008–T013)  [фабрика; каркас для C]
          → C (T014–T019)  [migrate/partialize/pruneOrphans в фабрике]
      → D (T020–T024)  [зависит от A: рефетч]
  ⏸️ /model → Sonnet
      → E (T025–T030)  [зависит от A: SWR вокруг fetchAllSheets]
      → F (T031–T035)  [tech-auth; isTechAuth-out уже сделан в C/T016]
  → Polish/гейты (T036–T040)
```

**Критический путь**: A → B → C (фабрика до migrate-конфига). D зависит только от A (можно после A,
параллельно B/C по коду, но под-коммит порядок A→B→C→D). E зависит от A. F независим (кроме T016 в C).

**Параллелизуемо `[P]`**: тесты частей (T006/T012/T018/T023/T029/T034) — разные файлы, пишутся рядом со
своей частью. T002 (helper) — параллельно Setup.

## Стратегия реализации (MVP-инкременты)

- **MVP-1 (наибольшая ценность/риск)**: часть C (US1) — `migrate`, чтобы релиз не ломал активную сделку.
  Требует A+B как основу (фабрика держит конфиг migrate).
- **Инкремент 2**: D (US2) — рефетч везде (решение №3, поведенческий баг Опта).
- **Инкремент 3**: E (US3) + F (US4) — устойчивость сети и session-only доступ (механика, Sonnet).

## Формат-валидация

Все задачи — `- [ ] Tnnn [P?] [USn?] описание + путь`. Setup/Polish — без `[US]`. Каждая задача с путём
к файлу. Гейт-задачи включают проверку `git diff golden` пуст (инвариант SC-001).
