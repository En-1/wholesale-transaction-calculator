# Research: Фаза 0 — гейты качества

Все решения предопределены [docs/phase-0-task-spec.md](../../docs/phase-0-task-spec.md) и
[docs/architecture-review.md](../../docs/architecture-review.md). NEEDS CLARIFICATION нет.

## D1 — Починка 6 ошибок `tsc --strict`

**Decision**: точечные поведение-эквивалентные правки (подтверждены прогоном `tsc --noEmit --strict` — ровно 6):
- `AgencyTab.tsx:875` `'Лoom'`→`'Лом'` (второй операнд `|| 'Лом'` уже ловит — число не меняется).
- `AgencyTab.tsx:1001`, `ContractTab.tsx:853`, `WholesaleTab.tsx:1048`: `rawValue.result ?? null` (следом null-гард→0).
- `WholesaleTab.tsx:929`: `pg ?? ''` (`pg` прошёл `isNotZeroGroup`).
- `shared.tsx:1111`: локальный каст `as React.RefObject<HTMLDivElement>`.

**Rationale**: минимальная поверхность, ноль изменений в вычислениях.
**Alternatives**: бамп `@types/react` для ref — отклонён (риск побочных ошибок; каст локальнее).

## D2 — Поэтапное включение strict

**Decision**: `noImplicitAny` (0 ошибок) → `strictNullChecks` (после D1) → `strict:true`. Echo-заглушку `typecheck` удалить; оставить только `typecheck:strict` → `tsc --noEmit`.
**Rationale**: изоляция источника при неожиданных ошибках (допустимое отклонение task-spec).

## D3 — ESLint flat config (eslint@9)

**Decision**: `@eslint/js` + `typescript-eslint` + `eslint-plugin-react-hooks` + `eslint-plugin-react-refresh`.
Правила: `react-hooks/rules-of-hooks:error`, `react-hooks/exhaustive-deps:error`,
`@typescript-eslint/no-explicit-any:warn` (baseline `documents.tsx`), `no-restricted-syntax`/`no-restricted-globals`/`no-restricted-properties` на `document.getElementById/querySelector/addEventListener` и `alert/confirm/prompt`.
`lint` = `eslint . --max-warnings=0`.
**Rationale**: `exhaustive-deps` — страж расчёта в `useMemo`; `no-restricted-*` энфорсит конституцию (без DOM-мутаций/нативных диалогов).
**Alternatives**: legacy `.eslintrc` — отклонён (eslint@9 по умолчанию flat).

## D4 — vitest

**Decision**: `vitest` в devDependencies; `test` = `vitest run`. 0 тестов допустимо (раннер рабочий; тесты — Фаза 1).
**Rationale**: снять echo-заглушку `toolchain-stubbed-no-runner`.

## D5 — CI ramp

**Decision**: `check` → `npm run lint` + `npm run typecheck:strict`; `test` → `npm test`. Вводить через `allow_failure:true`, снять после зелёного. `.fork_guard` на `check`/`test` НЕ распространять (ранняя обратная связь на форке).
**Rationale**: не заблокировать форк на этапе внедрения; сборка/деплой guard-ов остаются upstream-only.

## D6 — env-endpoint + единый пароль

**Decision**: `SCRIPT_URL` → `import.meta.env.VITE_SCRIPT_URL` с fallback на текущий литерал (локалка). `App.tsx` импортирует `TECH_PASSWORD` из `shared.tsx` вместо второго литерала. `.env.example` += `VITE_SCRIPT_URL`.
**Rationale**: убрать хардкод из бандла; единый источник пароля. Реальная бэкенд-защита — вне фронта (эскалация).

## D7 — Quick wins (мёртвый код)

**Decision**:
- `isLoading` (`shared.tsx`) — удалить. Проверено: 0 чтений вне `shared.tsx` (пишется, но не читается) → удаление поведение-эквивалентно (снят из интерфейса `ApiStoreState`, initial, `setApiData`, `reportApiError`, `migrate`).
- Лист `Metal` — **оставить**, вопреки гипотезе `metal-sheet-fetched-unused`. Проверка ссылок показала реальных потребителей: `WholesaleTab.tsx:182` (`metalData: s.metal.parsed`) и `TechTab.tsx:52` (редактирование raw в тех-разделе). Удаление из `fetchAllSheets` убрало бы сетевой запрос → это изменение поведения, недопустимое в Фазе 0. Решение задокументировано здесь.

**Rationale**: гигиена; не влияет на числа. `Metal` реально используется — сработал принцип «проверь перед удалением».

## Инвариант поведения (FR-007)

Golden-master нет (Фаза 1) → страховка ручная: по 1 сделке на вкладку (S1/S3/S4 из test-scenarios.md), числа бит-в-бит до/после.
