# Task-spec: Фаза 0 — гигиена и разблокировка гейтов качества

_По шаблону [templates/task-spec.md](../templates/task-spec.md). Фаза 0 из
[refactoring-roadmap.md](refactoring-roadmap.md). Все изменения — behavior-preserving._

## Что нужно сделать

Включить реальные гейты качества (typecheck:strict, ESLint, тест-раннер) и убрать блокеры,
не меняя финансового поведения калькулятора.

## Зачем это нужно

Для команды и для безопасности будущего рефакторинга: сейчас `test`/`lint`/`typecheck` — echo-заглушки,
CI гарантированно ложно-зелёный, регрессии расчёта не ловятся. Замер показал, что долг типов мал
(6 тривиальных ошибок под `--strict`), поэтому гейты можно включить за 1–2 дня и получить автоматическую
защиту для всех последующих фаз.

## Что входит в задачу

1. **Починка 6 ошибок `tsc --noEmit --strict`** (поведение-эквивалентно):
   - `src/AgencyTab.tsx:875` — `'Лoom'` (латинские o) → `'Лом'` (второй операнд `|| 'Лом'` уже ловит, число не меняется).
   - `src/AgencyTab.tsx:1001`, `src/ContractTab.tsx:853`, `src/WholesaleTab.tsx:1048` — `rawValue = rawValue.result ?? null` (следом уже есть null-гард → 0, поведение сохраняется).
   - `src/WholesaleTab.tsx:929` — `priceGroup: pg ?? ''` (`pg` уже прошёл `isNotZeroGroup`).
   - `src/shared.tsx:1111` — ref-тип: локальный каст `as React.RefObject<HTMLDivElement>` либо бамп `@types/react` до `^18.3.17`.
2. **tsconfig — поэтапно:** `noImplicitAny:true` (0 ошибок) → `strictNullChecks:true` (после п.1) → `strict:true`. Убрать echo-заглушку `typecheck` из `package.json`, направить на реальный `tsc`.
3. **ESLint (flat config, eslint@9):** `@eslint/js` + `typescript-eslint` + `eslint-plugin-react-hooks` + `eslint-plugin-react-refresh`. Правила: `react-hooks/rules-of-hooks:error`, `react-hooks/exhaustive-deps:error`, `@typescript-eslint/no-explicit-any:warn` (baseline `documents.tsx`), `no-restricted-syntax`/`no-restricted-globals`/`no-restricted-properties` на `document.getElementById/querySelector/addEventListener` и `alert/confirm/prompt`. `lint` = `eslint . --max-warnings=0`.
4. **vitest:** добавить в `devDependencies`, `test` = `vitest run`. Пересобрать dev-образ.
5. **CI (`.gitlab-ci.yml`):** `check` → реальные `lint` + `typecheck:strict`; `test` → `vitest run`. Вводить через `allow_failure:true`, снимать после зелёного. НЕ распространять `.fork_guard` на `check`/`test` (ранняя обратная связь на форке).
6. **Quick wins:**
   - `SCRIPT_URL` → `import.meta.env.VITE_SCRIPT_URL` (fallback на текущее значение для локалки).
   - Единый источник пароля тех-раздела: `App.tsx` импортирует `TECH_PASSWORD` из `shared.tsx` вместо второго литерала (`App.tsx:96`).
   - Удалить мёртвый `isLoading` (`shared.tsx`) — либо задействовать для скелета загрузки.
   - Решить судьбу листа `Metal` (не используется): убрать из `fetchAllSheets`/снапшота или вынести в ленивый фетч.

## Как понять, что задача готова

- [ ] `npm run typecheck:strict` возвращает exit 0 (0 ошибок).
- [ ] `tsconfig.json`: `strict:true`; echo-заглушка `typecheck` удалена.
- [ ] `npm run lint` (`eslint . --max-warnings=0`) проходит; `exhaustive-deps` активно.
- [ ] `npm test` (`vitest run`) запускается (хотя бы 0 тестов, раннер рабочий).
- [ ] CI-стадии `check`/`test` выполняют реальные команды (в т.ч. на форке).
- [ ] `SCRIPT_URL` берётся из env; пароль тех-раздела имеет единственный источник.
- [ ] Ручной прогон приложения: расчёт на контрольной сделке даёт **те же** числа, что до правок (визуальная сверка по `test-scenarios.md`).

## Что точно не входит

- Вынос чистого расчётного слоя `calc.ts` (Фаза 2).
- Golden-master и тесты формул (Фаза 1).
- Любые правки, меняющие числа/вывод (Фазы 3–4).
- Реальная защита тех-раздела на бэкенде (эскалация — вне фронта).

## Ограничения

- Строгий стек: React функц., Tailwind utility-only, inline SVG, split zustand, flat, без DOM-мутаций
  и нативных диалогов. ESLint эти правила энфорсит, но сам их не нарушает.
- Только dev-инструменты и точечные типо-фиксы — **финансовое поведение не меняется**.
- Не хранить секреты в репозитории; `SCRIPT_URL`/пароль — через env / единый источник.
- Двухконтурная модель (форк `main` / upstream на релизе) сохраняется; `allow_failure` не блокирует форк.

## Требования и трассировка

- `REQ-0.1` — зелёный `typecheck:strict`: починить 6 строк (см. «Что входит», п.1) → проверка: `npm run typecheck:strict` exit 0.
- `REQ-0.2` — строгий tsconfig: `noImplicitAny`→`strictNullChecks`→`strict` → проверка: сборка + typecheck зелёные.
- `REQ-0.3` — ESLint с `exhaustive-deps` → проверка: `npm run lint` проходит, намеренная ошибка deps ловится.
- `REQ-0.4` — тест-раннер vitest → проверка: `npm test` запускается.
- `REQ-0.5` — реальные CI-гейты → проверка: пайплайн выполняет lint/tsc/vitest, не echo.
- `REQ-0.6` — конфигурируемый endpoint + единый пароль → проверка: смена `VITE_SCRIPT_URL` меняет источник без правки кода; пароль в одном месте.
- `REQ-0.7` — поведение сохранено → проверка: ручная сверка чисел на контрольной сделке (golden ещё нет).

## Риск

**Низкий.** Только тулинг и поведение-эквивалентные типо-фиксы. Главный остаточный риск — п.1
затронет `src/` (гейт `guard-src` требует активной spec-kit фичи; открыть через `/speckit-specify`
перед правкой). Отсутствие golden-master компенсируется ручной сверкой чисел (`REQ-0.7`).

## Что нужно проверить перед сдачей

- `typecheck:strict`, `lint`, `test` — все зелёные локально и в CI.
- Ручная сверка расчёта на 1 сделке каждой вкладки (числа не изменились).
- Секреты не попали в репозиторий; `.env.example` дополнен `VITE_SCRIPT_URL`.
- `docs/testing-baseline.md` обновлён (typecheck больше не заглушка; при появлении golden — план хука).

## Допустимые отклонения

- Если `strict:true` целиком вскроет неожиданные ошибки сверх 6 — зафиксировать в этом task-spec,
  при необходимости включать `strictNullChecks`/`noImplicitAny` раздельно и довести до зелёного поэтапно.
- Если бамп `@types/react` даёт побочные ошибки — предпочесть локальный каст в `shared.tsx:1111`.
- **no-explicit-any baseline:** file-level `off` оставлен только для `documents.tsx` (37 вхождений — граница
  документов, Фаза 4). Единичные `any` в табах (`ClientEditBlock` ×3, Фаза 2) и `shared.tsx` (`migrate`, Фаза 5)
  забейслайнены точечными inline-disable, чтобы новый `any` в этих файлах ловился.
- **no-unused-vars:** намеренно `off` в Фазе 0 (13 пред-существующих неиспользуемых имён; ретайпинг/чистка —
  Фаза 5, `deal-store-boilerplate`/дедуп). `noUnusedLocals`/`noUnusedParameters` в tsconfig тоже `false` —
  контроль неиспользуемого включается в Фазе 5, не раньше (иначе — правки вне объёма без golden-master).
- **allow_failure ramp:** `check`/`test` были введены с `allow_failure:true`; **снято 2026-07-13** после
  зелёного пайплайна — гейты блокирующие. Впредь CI-гейты вводятся сразу блокирующими (`docs/testing-baseline.md`).
- **Применено (2026-07-13):** три `rawValue.result ?? null` заменены на `?? 0` вместо `?? null`.
  Причина: переменная `rawValue` имеет невыводимый-в-null тип `ExcelJS.CellValue`, поэтому `?? null`
  не проходит `tsc --strict`. `parseNum(0)` и `parseNum(undefined)` оба дают `0`, downstream
  error-гард не затрагивается → поведение идентично. `shared.tsx:1111` — локальный каст (без бампа @types).
  `AgencyTab:875` — упрощено до `priceType === 'Лом' ? 585 : 999.9` (тип `'Лом' | 'Чистота'`).
