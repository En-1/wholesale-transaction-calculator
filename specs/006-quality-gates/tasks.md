# Tasks: Фаза 0 — реальные гейты качества и гигиена

**Feature**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Источник REQ**: [docs/phase-0-task-spec.md](../../docs/phase-0-task-spec.md)

Тесты формул НЕ запрашиваются (Фаза 1). Раннер vitest ставим, но тест-задач не генерируем.
Инвариант: финансовые числа не меняются (FR-007) — страховка ручной сверкой.

## Phase 1: Setup

- [x] T001 Прогнать `npx tsc --noEmit --strict` и зафиксировать, что ошибок ровно 6 (baseline перед правками) — команда в корне репо.

## Phase 2: Foundational

_Нет блокирующих предпосылок сверх активной spec-kit фичи (feature.json уже создан → guard-src открыт)._

## Phase 3: User Story 1 — реальные гейты качества (P1)

**Goal**: typecheck:strict / lint / test выполняют реальные команды и зелёные.
**Independent Test**: `npm run typecheck:strict && npm run lint && npm test` — exit 0; намеренная ошибка `exhaustive-deps` краснит lint.

### Починка 6 ошибок tsc (FR-001, все поведение-эквивалентны)

- [x] T002 [P] [US1] `src/AgencyTab.tsx:875` — заменить литерал `'Лoom'` (латинские o) → `'Лом'`.
- [x] T003 [P] [US1] `src/AgencyTab.tsx:1001` — `rawValue = rawValue.result ?? null` (следом уже null-гард→0).
- [x] T004 [P] [US1] `src/ContractTab.tsx:853` — `rawValue = rawValue.result ?? null`.
- [x] T005 [P] [US1] `src/WholesaleTab.tsx:1048` — `rawValue = rawValue.result ?? null`.
- [x] T006 [P] [US1] `src/WholesaleTab.tsx:929` — `priceGroup: pg ?? ''` (`pg` уже прошёл `isNotZeroGroup`).
- [x] T007 [P] [US1] `src/shared.tsx:1111` — локальный каст `as React.RefObject<HTMLDivElement>` (без бампа @types/react).

### tsconfig + скрипты (FR-002)

- [x] T008 [US1] `tsconfig.json` — включить поэтапно `noImplicitAny:true` → `strictNullChecks:true` → `strict:true`; убедиться `tsc --noEmit` зелёный после T002–T007.
- [x] T009 [US1] `package.json` — удалить echo-заглушку `typecheck`; оставить `typecheck:strict` = `tsc --noEmit`; `lint` = `eslint . --max-warnings=0`; `test` = `vitest run`.

### ESLint flat config (FR-003)

- [x] T010 [US1] Добавить в devDependencies: `eslint@9`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` (`package.json`); установить.
- [x] T011 [US1] Создать `eslint.config.js` (flat): `react-hooks/rules-of-hooks:error`, `react-hooks/exhaustive-deps:error`, `@typescript-eslint/no-explicit-any:warn` (baseline `documents.tsx`), `no-restricted-syntax`/`no-restricted-globals`/`no-restricted-properties` на `document.getElementById/querySelector/addEventListener` и `alert/confirm/prompt`.
- [x] T012 [US1] Прогнать `npm run lint`; довести до 0 warnings (без нарушений стека самим конфигом).

### vitest (FR-004)

- [x] T013 [US1] Добавить `vitest` в devDependencies (`package.json`), установить; убедиться `npm test` (`vitest run`) запускается (0 тестов ок).

### CI (FR-005)

- [x] T014 [US1] `.gitlab-ci.yml` — `check` → `npm run lint` + `npm run typecheck:strict`; `test` → `npm test`; ввести `allow_failure:true` (ramp), НЕ распространять `.fork_guard` на `check`/`test`.

## Phase 4: User Story 2 — env-endpoint + единый пароль (P2)

**Goal**: endpoint из env, пароль в одном месте.
**Independent Test**: смена `VITE_SCRIPT_URL` меняет источник без правки кода; grep пароля даёт один литерал.

- [x] T015 [US2] `src/shared.tsx` — `SCRIPT_URL` → `import.meta.env.VITE_SCRIPT_URL ?? '<текущий литерал>'` (fallback для локалки).
- [x] T016 [US2] Единый источник пароля: экспорт `TECH_PASSWORD` из `src/shared.tsx`; `src/App.tsx` (~:96) импортирует его вместо второго литерала.
- [x] T017 [P] [US2] `.env.example` — добавить `VITE_SCRIPT_URL=` с комментарием.

## Phase 5: Гигиена (мёртвый код, FR-008)

- [x] T018 [P] Удалить мёртвый `isLoading` в `src/shared.tsx` (либо задействовать для скелета — по факту использования).
- [x] T019 Проверить ссылки на лист `Metal`; если не используется — убрать из `fetchAllSheets`/снапшота или задокументировать причину оставить (не менять числа).

## Phase 6: Polish & верификация

- [x] T020 Обновить `docs/testing-baseline.md` (typecheck больше не заглушка; при появлении golden — план хука `posttool-check`).
- [x] T021 Прогнать локально: `npm run typecheck:strict`, `npm run lint`, `npm test`, `npm run build` — все зелёные.
- [x] T022 [US3] Ручная сверка поведения (FR-007). Выполнен runtime-smoke на dev-сборке со ВСЕМИ правками Фазы 0: все три вкладки (ДКП/Подряд/Агентский) грузятся, тянут живые данные, считают скоринг/скидки/полосы допуска, **0 ошибок в консоли**. Скоринговые скидки ДКП (24.0/13.0/11.0%) совпали со структурой S1; группы Подряда (1-9 фианитов…) — со структурой S3. Точная бит-в-бит сверка чисел с `test-scenarios.md` не выполнялась осознанно: цены во внешнем API дрейфуют ежедневно (эталон снят в другой день) → детерминированная сверка возможна только на пиновом `ApiDataSnapshot` (Фаза 1). Инвариант чисел дополнительно подтверждён статически (каждая правка типо-/поведение-эквивалентна) и независимой трассой formula-verifier.

## Dependencies

- T002–T007 (правки src) → T008 (strict зелёный) → T009.
- T010 → T011 → T012 (ESLint).
- T013 (vitest) независимо; T014 (CI) после T009/T012/T013.
- US2 (T015–T017) независимо от US1.
- Phase 6 — после всех.

## Parallel opportunities

- T002–T007 — разные строки/файлы, параллельны [P].
- T017, T018 — параллельны прочему.

## MVP

US1 (Phase 3) — реальные гейты. US2 и гигиена — инкремент.
