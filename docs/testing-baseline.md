# Тестовая база (testing baseline)

Конвенции по проверкам и тестам калькулятора. На них опираются Definition of Done и опциональные
PostToolUse-хуки (`.agents/plugins/standards-hooks/scripts/posttool-check.mjs`).

## Команды (`package.json`)

| Команда | Сейчас | Цель |
|---|---|---|
| `npm run typecheck:strict` | **реальный** `tsc --noEmit`, `strict:true`, 0 ошибок (Фаза 0); теперь также покрывает `tests/` (`tsconfig.json` include) | зелёный = DoD |
| `npm run lint` | **реальный** `eslint . --max-warnings=0` (flat config, Фаза 0); покрывает `tests/**/*.{ts,tsx}` | зелёный = DoD |
| `npm test` | **реальный** `vitest run` — 97 тестов (юнит + golden), зелёные и детерминированные (Фаза 1) | vitest (unit/интеграционные) |
| `npm run test:golden` | **реальный** `vitest run tests/golden` — 6 файлов golden-master (Фаза 1) | golden-master для расчёта |

- Echo-заглушка `typecheck` удалена (Фаза 0). `typecheck:strict` — единственный источник истины по типам; `tsconfig.json` переведён на `strict:true`.
- **Дед-код гейт включён (closeout-013, 2026-07-21).** `tsconfig.json`: `noUnusedLocals: true`,
  `noUnusedParameters: true` (отложено с Фазы 0, закрыто перед релизом). `eslint.config.js`:
  `@typescript-eslint/no-unused-vars: error` (TS-aware, вместо шумного base-правила `no-unused-vars`,
  которое остаётся `off`) с `argsIgnorePattern: '^_'` / `varsIgnorePattern: '^_'` — конвенция для
  намеренно неиспользуемого параметра общей сигнатуры (например, `_clientInn` в `documents.tsx`, когда
  функция не использует поле, но позиция параметра фиксирована вызывающим кодом). Важный нюанс:
  `noUnusedParameters` у `tsc` нативно игнорирует параметры с префиксом `_`, но `noUnusedLocals` —
  **не игнорирует** обычные `const`/`let` с префиксом `_` (в отличие от eslint, где `varsIgnorePattern`
  распространяется и на локали) — поэтому мёртвые локальные переменные закрываются удалением, а не
  `_`-префиксом. Закрыто 20 находок (импорты/локали трёх табов и `shared.tsx`, параметры
  `documents.tsx`) + мёртвый экспорт `TableSkeleton`; разовый `npx knip` снял ещё 4 мёртвых
  module-level экспорта `shared.tsx` (`TRANSITION_CLASSES`, `parseConstSheet`, `SheetTable`,
  `ConstSheet` — используются локально, но не потреблялись снаружи файла). См.
  `specs/013-dead-code-gate/`.
- ESLint энфорсит стек (конституция §II–III): `react-hooks/exhaustive-deps=error`, запрет DOM-мутаций и нативных диалогов (`no-restricted-*`). Пред-существующие нарушения (нативный `mousedown` меню металлов, `alert` тех-раздела, спорные deps) забейслайнены inline-комментариями `// eslint-disable-next-line … -- Фаза N` со ссылкой на роадмап; правятся в соответствующих фазах.
- `@typescript-eslint/no-explicit-any=warn` глобально; на `documents.tsx` — `error` (Фаза 4, фича 010: граница «вкладка↔документ» дотипизирована `PriceListRow`/`ScoringPivot`/`*InternalApprovalPayload`). Остаточные единичные `any` в табах/`shared.tsx` (`ClientEditBlock`/`migrate`) — точечные inline-disable, ужесточаются по мере дотипизации.
- `--passWithNoTests` снят из `test` (Фаза 1) — раз тесты реально есть, «зелёный на нуле тестов» больше не допускается молча.
- Тесты живут в `tests/`, отдельно от `src/` (Фаза 1: `unit/`, `golden/`, `helpers/`, `fixtures/`, `setup.ts`).

## Одна команда — одно число

Вердикт гейта и Definition of Done опираются на число зелёных тестов — значит оно обязано быть
**воспроизводимым**.

- **Одна команда — одно число.** Оно записывается в артефакт заморозки (`docs/handoff/*.md`), в вердикт
  гейта (`docs/gates/*.md`) и в `tasks.md` фичи; во всех трёх местах — одинаковое. «Всё чисто» без числа
  не считается.
- **Состав объясним построчно.** Изменилось число — сказать, из чего сложилось (`было N базы + M новых`).
- **`skip` обязан быть назван:** какие тесты, при каком условии скипаются, что означает их появление и на
  что смотреть, если их станет больше. Skip без имени и условия — то же, что красное без причины.
- **Проверки, зелёность которых зависит от внешних данных** (состояние источника, ответ API), не должны
  попадать в набор, гейтящий MR: набор, иногда красный по неважной причине, обесценивает красное вообще —
  ему перестают верить, и тогда он не поймает важное. Отделять маркером, а не выключением: своя команда,
  своё число, свой владелец. Здесь такие проверки пока не завелись — расчёт идёт от замороженной
  фикстуры `tests/fixtures/api-snapshot-2026-07-13.json`; правило действует на будущее, в том числе на
  Эпик 1 (живой источник за BFF).

## CI-гейты — сразу блокирующие (без ramp)

CI-стадии `check`/`test` включаются **блокирующими с первого дня** — без `allow_failure`-ramp и без
ручного шага «снять после зелёного». В двухконтурной модели это безопасно: на форке работа идёт прямо
в `main`, merge-гейта там нет → красный пайплайн ничего не блокирует, только сигналит; настоящий
блокирующий гейт — **MR форк → upstream** (туда уезжает тот же `.gitlab-ci.yml`, красный не пускает).
`.fork_guard` на `check`/`test` не распространяется — ранняя обратная связь нужна и на форке.

## Golden-master (характеристические тесты) — заведён (Фаза 1, 2026-07-13, фича `007-golden-master`)

Продукт критичен к расчёту (Конституция, Принцип I: числа на экране и в документах совпадают
бит-в-бит). Текущее поведение расчёта (включая известные баги и расхождения «документ ≠ экран»)
заморожено характеристическими тестами **до** выноса чистого ядра (Фаза 2):

- эталонный вход — пиновая фикстура `tests/fixtures/api-snapshot-2026-07-13.json` (реальный дамп
  `useApiStore`: 435 строк export, 54 scoring, 5 terms, 18 metal), засевается через `setApiData` без сети;
- `tests/golden/wholesale.dealCalculations.test.tsx`, `contract.dealCalculations.test.tsx`,
  `agency.dealCalculations.test.tsx` — полный `dealCalculations` + сводный борд на сценарий из
  `test-scenarios.md` (S1–S4) с активным скорингом на каждой вкладке;
- `tests/golden/reverse-margin.test.tsx` — `applyMassAction` на `target=0` (характеризует
  guard-controlled no-op, `shared.tsx:1381` и анал.) и `target=0.99` (граница `Math.min(x,0.99)`);
  включает известный баг `agency-nds-no-fallback`;
- `tests/golden/document-payload.test.tsx` — аргументы `download*` (PriceList, InternalApproval) для
  всех трёх вкладок, с исполняемой проверкой равенства входов PDF/XLSX и комментариями-ссылками на
  известные расхождения (`pricelist-base-price-pdf-vs-screen-xlsx`, `rounding-only-in-pdf` и др.);
- `tests/golden/edge-cases.test.tsx` — нулевая/отрицательная маржа, отрицательная скидка (наценка, решение №1);
- `tests/unit/shared.helpers.test.ts` + `apiSnapshot.equivalence.test.ts` — чистые хелперы `shared.tsx`
  (включая закреплённый инвариант `parsePercent('25%') === parsePercent('0.25')`) и сверка
  `.parsed` ⇄ `buildApiSnapshotFromRawMatrices(.raw)`.
- Любой diff `.snap` = падение теста → изменение обязано быть осознанным (`vitest -u` + review диффа,
  см. [quickstart.md фичи 007](../specs/007-golden-master/quickstart.md)), отражённым в трассе
  `REQ → код → проверка`.
- Известные ограничение: `priceListTable`/`rawRows` в снапшотах сужены до представительной выборки
  (`SNAPSHOT_SAMPLE_LIMIT`/без `rawRows`) — сам расчёт не обрезан, обрезано только представление в
  `.snap` для читаемого диффа (см. комментарии в файлах теста).

`test:golden` = `vitest run tests/golden` — подмножество для расчётных модулей; `test` = `vitest run`
(полный набор `tests/unit` + `tests/golden`, 97 тестов на момент закрытия Фазы 1 — число растёт с
покрытием, ориентир, не константа).

## Хуки

`.agents/plugins/standards-hooks/scripts/posttool-check.mjs` **подключён** в `.claude/settings.json` (`PostToolUse`, Фаза 1):

```json
"PostToolUse": [
  {
    "matcher": "Edit|Write",
    "hooks": [
      { "type": "command", "command": "node .agents/plugins/standards-hooks/scripts/posttool-check.mjs \"(^|/)src/\" \"npm run -s typecheck:strict\"" },
      { "type": "command", "command": "node .agents/plugins/standards-hooks/scripts/posttool-check.mjs \"(^|/)src/.*(shared|WholesaleTab|ContractTab|AgencyTab|documents)\" \"npm run -s test:golden\"" }
    ]
  }
]
```

Обе команды проверены вручную (T016, фича 007): намеренная типовая ошибка в `src/App.tsx` ловится
`typecheck:strict`; безопасная правка проходит молча. `secret-scan.mjs` (PreToolUse) продолжает
блокировать запись новых секретов; на захардкоженный `TECH_PASSWORD` (единственный источник —
`shared.tsx`) реагирует ожидаемо. Endpoint внешнего API — `import.meta.env.VITE_SCRIPT_URL` (fallback
— литерал в `shared.tsx`).
