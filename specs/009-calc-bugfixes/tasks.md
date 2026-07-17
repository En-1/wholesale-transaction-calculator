---
description: "Task list — Фаза 3 (009-calc-bugfixes): починка краевых багов расчёта"
---

# Tasks: Починка подтверждённых краевых багов расчёта (Фаза 3)

**Input**: Design documents from `/specs/009-calc-bugfixes/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, quickstart.md

**Tests**: ВКЛючены — DoD требует новый юнит-тест на КАЖДЫЙ фикс (край, что падал) + дисциплину golden.

**Порядок фаз = порядок реализации из task-spec** (зависимости, не приоритет): сперва источники `NaN`
(REQ-3.1 / US1, REQ-3.3 / US3), затем клэмп скидки (REQ-3.2 / US2), затем `NaN`-политика (REQ-3.4 / US4),
затем комментарий (REQ-3.5 / US5) — так к моменту снятия `|| 0` источников `NaN` уже нет. **Коммит по фиксу.**

## ✅ СТАТУС: ЗАКРЫТО (2026-07-17)

Все 5 фиксов реализованы, коммит по фиксу (форк `origin/main`): `3460b25` (REQ-3.1), `8a5ab83`
(REQ-3.3), `99b60b5` (REQ-3.2), `76c0295` (REQ-3.4), `309df5f` (REQ-3.5), `8dc9112`/`e786be3` (полиш).
Гейты: `typecheck:strict`/`lint`/`test` зелёные (172 теста, +12 новых); golden-дисциплина —
изменён ТОЛЬКО `reverse-margin.snap` (2 намеренных Agency-снапшота); `/speckit-analyze` PASS;
`formula-verifier` **PASS** (все 5 REQ, трасса + ручной пересчёт); `code-reviewer` **PASS** (нет must-fix).

**Примечания к реализации:**
- **T003** реализован не отдельным файлом, а перепрофилированием интеграционного теста
  `tests/golden/reverse-margin.test.tsx` (Agency НДС='' → проверка конечности) — task допускал «или
  интеграционно через редьюсер».
- **ДОЛГ (Фаза 4)** из code-review (should-fix): virtual-выручка сводки Подряда (`ContractTab.totalMetrics`)
  дублирует построчный `calc.ts` — корень `contract-virtual-nds-divergence`. REQ-3.4 выровнял делитель
  (getNds), но дедуп (вынести `virtualRevenue`/`virtualRowMargin` в `ContractCalcResult`, как у Агента)
  требует изменения формы `CalcResult` — это Фаза 4. Помечено в коде (`ContractTab.tsx`).
- **Для владельца (из formula-verifier):** экстремальная наценка на крае `target=0.99` (≈ −85400%) —
  математически верный инверс при 99% целевой марже и допустим по решению №1; при желании UX-гард — Фаза 4+.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: можно параллелить (другой файл, нет зависимостей)
- **[Story]**: US1..US5 (маппинг на user stories spec.md)

---

## Phase 1: Setup (базовая линия)

**Purpose**: убедиться, что регрессии атрибутируемы — стартуем с зелёного.

- [x] T001 Убедиться, что фича 009 открыта (`.specify/feature.json` → `specs/009-calc-bugfixes`; снят блок `guard-src` на `src/`).
- [x] T002 Зафиксировать зелёную базу: прогнать `npm run typecheck:strict`, `npm run lint`, `npm test -- --run` — все зелёные ДО любой правки (иначе разобрать до старта).

---

## Phase 2: Foundational (блокирующие предпосылки)

**Purpose**: N/A для этой фичи. Ядро (`calc.ts`: `clampLoss`, `getNds`, реверс-формулы, `compute*Deal`)
уже существует (Фаза 2). Новой инфраструктуры не требуется — переходим к user stories.

**Checkpoint**: база зелёная → правки можно начинать.

---

## Phase 3: User Story 1 — Обратная маржа Агента без NaN при пустом НДС (Priority: P1) 🎯 REQ-3.1

**Goal**: пустой справочник НДС больше не даёт `NaN`/`Infinity` в подобранной скидке Агента.

**Independent Test**: в сторе Агента `'НДС Россия' = ''`, массовая маржа → все скидки конечны.

### Tests for User Story 1

- [x] T003 [US1] Новый юнит-тест: обратная маржа Агента при пустом НДС даёт конечную скидку (не `NaN`/`Infinity`) в `tests/unit/agency-nds-fallback.test.ts` (или интеграционно через редьюсер `useAgencyStore.applyMassAction`). Написать так, чтобы падал на текущем коде.

### Implementation for User Story 1

- [x] T004 [US1] В редьюсере Агента `applyMassAction` (`src/shared.tsx:~1860`) ввести `const nds = getNds(constData);` и заменить оба `parseNum(constData['НДС Россия'])` на `nds` (строки ~1879, ~1881). Симметрия с Опт/Подряд.
- [x] T005 [US1] Обновить frozen-комментарий `src/shared.tsx:~1877-1878` (agency-nds-no-fallback закрыт в Фазе 3, фича 009).
- [x] T006 [US1] Обновить комментарии в `src/calc.ts` про фолбэк Агента: заголовок модуля (`:9`), `getNds` (`:192-196`), `agencyDiscountForMargin` (`:1086-1089`) — снять «→ Фаза 3» для НДС.
- [x] T007 [US1] Прогнать `npm run test:golden`. Ожидаемо покраснеет ТОЛЬКО `reverse-margin` снапшот `Agency НДС='' target=0.99` (был `NaN` → стал конечным). Обновить осознанно (`npx vitest -u tests/golden/reverse-margin.test.tsx`), проверить дифф, обновить описание/комментарий теста (снять «замороженный факт», ссылка → Фаза 3). Любой ИНОЙ красный снапшот = STOP.
- [x] T008 [US1] Прогнать `npm test -- --run` (T003 зелёный). Коммит: `fix(009): фолбэк НДS ||1.2 в обратной марже Агента (REQ-3.1)`.

**Checkpoint**: US1 самостоятельно проверяема; NaN-путь Агента устранён.

---

## Phase 4: User Story 3 — Двусторонний clampLoss (Priority: P2) 🎯 REQ-3.3

**Goal**: `clampLoss` ограничивает потери в `[0, 0.9999]` (снизу и сверху). Источник искажения устранён до снятия `|| 0`.

**Independent Test**: `clampLoss(-0.5)=0`, `clampLoss(0.99995)=0.9999`, норма не меняется.

### Tests for User Story 3

- [x] T009 [P] [US3] Новый юнит-тест `clampLoss` в `tests/unit/clamp-loss.test.ts`: `-0.5→0`, `0.99995→0.9999`, `0.5→0.5`, `1.5→0.9999`, `0→0`, `0.9999→0.9999`. Падает на текущем одностороннем коде (для `-0.5`).

### Implementation for User Story 3

- [x] T010 [US3] Заменить тело `clampLoss` (`src/calc.ts:179`) на `return Math.min(Math.max(x, 0), 0.9999);`.
- [x] T011 [US3] Обновить комментарий `src/calc.ts:173-177` (двусторонний клэмп, safeloss-one-sided-clamp закрыт в Фазе 3).
- [x] T012 [US3] Прогнать `npm run test:golden` — снапшоты НЕ должны меняться (нормальные потери в фикстуре). Любой красный = регрессия → STOP.
- [x] T013 [US3] Прогнать `npm test -- --run` (T009 зелёный). Коммит: `fix(009): двусторонний clampLoss [0,0.9999] (REQ-3.3)`.

**Checkpoint**: US3 проверяема; краевые потери не искажают металл-компенсацию.

---

## Phase 5: User Story 2 — Единый клэмп скидки (Priority: P1) 🎯 REQ-3.2

**Goal**: скидка ограничена только сверху `Math.min(x,1)` во всех трёх вкладках (массовый подбор И ручной ввод); отрицательная скидка (наценка) сохраняется везде (решение №1).

**Independent Test**: ручной «150» → 1 на всех вкладках; отрицательная цель → скидка<0 сохраняется в Подряде/Агенте.

### Tests for User Story 2

- [x] T014 [P] [US2] Новый юнит-тест ручного клэмпа в `tests/unit/manual-discount-clamp.test.ts`: в каждой из `computeWholesaleDeal`/`computeContractDeal`/`computeAgencyDeal` ручной `manualDiscount='150'` → `finalDiscount===1`; `manualDiscount='-15'` → `finalDiscount` сохраняет `-0.15`. Падает на текущем (нет верхнего клэмпа).
- [x] T015 [P] [US2] Новый юнит/интеграционный тест: массовый подбор под маржу на Подряде и Агенте, требующий наценки → записанная скидка `< 0` НЕ режется в `0` (`tests/unit/reverse-margin-negative.test.ts` или через редьюсер). Падает на текущем `Math.max(0,…)`.

### Implementation for User Story 2

- [x] T016 [US2] В `src/shared.tsx` убрать нижний клэмп в редьюсерах: Подряд (`:1661`) и Агент (`:1885`) — `Math.max(0, Math.min(newDiscount, 1))` → `Math.min(newDiscount, 1)`. Опт (`:1452`) НЕ трогать (уже так).
- [x] T017 [US2] В `src/calc.ts` ограничить ручной ввод сверху в трёх `compute*Deal`: `activeDiscount = manualDiscount !== '' ? Math.min(parseUserInputPercent(manualDiscount), 1) : scoringDiscount;` — Опт (`:560-563`), Подряд (`:740`), Агент (`:947`). Нижнюю границу НЕ ставить.
- [x] T018 [US2] Прогнать `npm run test:golden`. Опт `target=0.99` — не меняется (уже без нижнего клэмпа). `Agency target=0.99 margin` — изменится ТОЛЬКО если возникает отрицательная скидка: подтвердить диффом, обновить осознанно (`vitest -u`), иначе оставить. `edge-cases` (ручные ≤100%, включая `-15`) — байт-в-байт неизменны. Любой иной сдвиг = STOP.
- [x] T019 [US2] Прогнать `npm test -- --run` (T014, T015 зелёные). Коммит: `fix(009): единый верхний клэмп скидки, наценка допустима везде (REQ-3.2)`.

**Checkpoint**: US2 проверяема; «150»→1, наценка сохранена на всех вкладках.

---

## Phase 6: User Story 4 — Единая политика NaN + virtual-НДС Подряда (Priority: P2) 🎯 REQ-3.4

**Goal**: агрегаты Агента без `|| 0` (симметрия трёх вкладок); virtual-выручка сводки Подряда через `getNds`.

**Independent Test**: пустой НДС → virtual-маржинальность сводки Подряда согласована с построчной; агрегаты Агента без `|| 0`.

### Tests for User Story 4

- [x] T020 [P] [US4] Новый тест: при пустом НДС virtual-маржинальность сводки Подряда согласована с построчным `getNds`-путём (не `0` из сырого делителя) в `tests/unit/contract-virtual-nds.test.ts` (через рендер `ContractTab`/`totalMetrics` или прямой расчёт). Падает на текущем сыром делителе.

### Implementation for User Story 4

- [x] T021 [US4] В `src/ContractTab.tsx:340` заменить оба `parseNum(constData['НДС Россия'])` на `getNds(constData)`; упростить вакуумный гард `> 0` до прямого деления (как в построчном пути `computeContractDeal`). Добавить `getNds` в импорт из `./calc` (`src/ContractTab.tsx:80`).
- [x] T022 [US4] В `src/AgencyTab.tsx:370-379` убрать построчные `|| 0` в 8 агрегатах `totalMetrics` (симметрия с Опт `WholesaleTab:417-433` и Подряд).
- [x] T023 [US4] Обновить frozen-комментарий `tests/golden/edge-cases.test.tsx:85-92` (totalmetrics-nan-posture унифицирован в Фазе 3).
- [x] T024 [US4] Прогнать `npm run test:golden` — снапшоты НЕ меняются (валидный НДС: `getNds==parseNum`, конечные значения: `x||0==x`). Любой красный = регрессия → STOP.
- [x] T025 [US4] Прогнать `npm test -- --run` (T020 зелёный). Коммит: `fix(009): единая политика NaN + virtual-НДС Подряда через getNds (REQ-3.4)`.

**Checkpoint**: US4 проверяема; политика NaN симметрична, virtual-НДС согласован.

---

## Phase 7: User Story 5 — Инвариант единиц процентов (Priority: P3) 🎯 REQ-3.5

**Goal**: контракт единиц процентов задокументирован рядом с `parsePercent`; код не меняется.

**Independent Test**: комментарий присутствует; поведение/тесты `parsePercent` неизменны.

- [x] T026 [US5] Добавить комментарий-инвариант перед `parsePercent` (`src/calc.ts:142`): в справочнике только `"25%"` или доля `"0.25"`, никогда голое `"25"`; эвристика `num>1` безопасна при этом контракте (решение владельца №5). Код функции НЕ менять.
- [x] T027 [US5] Прогнать `npm test -- --run` — существующий тест `parsePercent('25%')===parsePercent('0.25')` зелёный; изменений поведения нет. Коммит: `docs(009): инвариант единиц процентов у parsePercent (REQ-3.5)`.

**Checkpoint**: US5 закрыта.

---

## Phase 8: Polish & Cross-Cutting

- [x] T028 Финальный прогон всех гейтов: `npm run typecheck:strict`, `npm run lint`, `npm test -- --run` — все зелёные.
- [x] T029 Сверить `git diff --stat tests/golden/**/*.snap`: в диффе ТОЛЬКО целевые снапшоты (US1 НДС Агента; при наличии — US2 Agency target=0.99). Несвязанные — байт-в-байт нетронуты.
- [x] T030 Проверить, что снят/обновлён «frozen»-комментарий по КАЖДОМУ закрытому багу (agency-nds, clampLoss, manual-discount, totalmetrics-nan, contract-virtual-nds) со ссылкой на Фазу 3 / фичу 009. `pickTier`-fallback комментарий — оставить (вне объёма).
- [x] T031 Обновить статус Фазы 3 в `docs/refactoring-roadmap.md` (◀ ТЕКУЩАЯ → ✅ ЗАКРЫТА, с итогами) и, при наличии, строку в `docs/roadmap.md`.
- [x] T032 Гейты перед выгрузкой: `/speckit-analyze` → `/speckit-verify` (formula-verifier, Opus) → `/speckit-review` (code-reviewer, Opus). Приложить артефакты.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: старт немедленно.
- **Foundational (Phase 2)**: N/A (ядро уже есть).
- **User Stories**: строгий порядок по зависимостям (task-spec): US1 → US3 → US2 → US4 → US5.
  US4 (снятие `|| 0`) ДОЛЖНА идти после US1/US3 (устранение источников `NaN`).
- **Polish (Phase 8)**: после всех US.

### Within Each User Story

- Тест пишется ПЕРВЫМ и падает до фикса → фикс → `test:golden` (разбор красного) → полный `test` → коммит.

### Parallel Opportunities

- Тесты T009/T014/T015/T020 помечены [P] — разные новые файлы, можно готовить параллельно. Но САМИ ПРАВКИ
  идут строго последовательно по фазам (общие файлы `calc.ts`/`shared.tsx`; и порядок NaN-источники→||0 обязателен).

---

## Implementation Strategy

MVP-инкремент = US1 (устранение самого разрушительного NaN-пути Агента). Далее по порядку зависимостей
US3 → US2 → US4 → US5. Каждый фикс — отдельный коммит в форк (`origin/main`); в upstream не уходит.
Дисциплина golden на каждом шаге: несвязанные снапшоты байт-в-байт, целевые — осознанно.

## Notes

- Правки локальны: `src/calc.ts` (clampLoss, ручной клэмп, комментарии), `src/shared.tsx` (редьюсеры:
  НДС + нижний клэмп), `src/AgencyTab.tsx` (`|| 0`), `src/ContractTab.tsx` (virtual-НДС).
- «Все правки в calc.ts» из task-spec — упрощение; фактические сайты — 4 файла (см. research.md D0). Это не
  расширение поведения, а точная локализация тех же 5 фиксов.
- Поведение меняется ТОЛЬКО как в `calc-opt-product-decisions`. Ничего «заодно».
