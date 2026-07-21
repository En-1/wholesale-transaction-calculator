# Дорожная карта рефакторинга «КалькуляторОПТ»

**Дата:** 2026-07-13 · Основана на [architecture-review.md](architecture-review.md) (71 находка, 8 измерений).

Порядок фаз задаётся **зависимостями, а не важностью**: нельзя чинить формулы, пока нечем поймать
регрессию. Сначала гейты и заморозка поведения, затем извлечение чистого ядра, затем правки чисел и
документов под защитой golden-master, в конце — инвазивная де-дупликация.

> Это не `docs/roadmap.md` (тот — про эпик→фичи, ведётся планирующим чатом). Здесь — техдолг/рефакторинг.

## Сквозные правила (guardrails)

- Правка `src/` — только через `task-spec` + трассировка `REQ → код → проверка`. Работа в форке
  `origin/main`; в upstream — при смене версии, через MR с приложенными артефактами
  (`/speckit-analyze` → `/speckit-verify` (formula-verifier) → `/speckit-review` (code-reviewer)).
- **Golden-master заводится ДО любого поведение-изменяющего рефактора расчёта** (Фаза 1 — предусловие
  Фаз 2–4).
- Изменение чисел/вывода документов — осознанное, с обновлением golden-эталона и отметкой в MR.
- Каждая задача помечена: **[=]** сохраняет поведение · **[Δ]** меняет поведение (нужен task-spec + сверка).

## Решения владельца продукта (2026-07-13), влияющие на фазы

1. Отрицательная скидка допустима **на всех вкладках** → унифицировать клэмп к `Math.min(x,1)`.
2. Базовая цена прайса **без наценки**; условия+наценку вынести в **шапку прайса** (новая мини-фича).
3. Сброс сделки **рефетчит справочники везде**; затирание профиля клиента — намеренно.
4. Импорт: пустой `result` формулы → **тихий 0** (фикс только типобезопасный).
5. Проценты в справочнике — формат `"25%"`/доля `"0.25"`, никогда голое `"25"` → `parsePercent`
   безопасен, только задокументировать инвариант.

---

## Модель и эффорт по фазам (экономия токенов)

Принцип: **модель под когнитивную нагрузку.** Sonnet — на хорошо специфицированную/механическую работу
под сеткой (golden-master + strict + hook ловят регрессию). Opus — на дизайн, correctness-critical правки
чисел и адверсариальную верификацию. Гейты `formula-verifier`/`code-reviewer` — всегда на Opus.
Эффорт: **medium** (рутина) / **high** (аккуратная корректность) / **extra** (самое сложное reasoning, редко).

**Переключение модели — вручную, человеком (рекомендация).** Модель — настройка сессии; на границе
этапов чат ОСТАНАВЛИВАЕТСЯ и просит человека переключить (`/model`), затем продолжает. Почему не авто:
(1) человек и так на естественном чек-пойнте; (2) это gate контроля расхода; (3) нет хрупкой авто-машинерии;
(4) прозрачно. Авто (делегирование под-этапа субагенту на другой модели) — только если в фазе есть большой,
чисто отделимый, дешёвый пакет (для SDD-потока обычно не оправдано). **Не более 1–2 переключений на фазу**,
на семантической границе.

Маркер в промпте: `⏸️ ПЕРЕКЛЮЧЕНИЕ: останови фазу, попроси человека /model → <модель/эффорт>, дождись «продолжай».`

| Фаза | База | Эффорт | Переключение (≤2) |
|---|---|---|---|
| 0 Гейты ✅ | Sonnet | high | verify-гейт на Opus |
| 1 Golden ✅ | Sonnet | high | — |
| 2 calc.ts | **Sonnet** | high | 1×↑ **Opus/high** на шаги 5–6 (три `compute*Deal`, обратные формулы) + `formula-verifier` |
| 3 Багфиксы | **Opus** | high (extra на НДС↔клэмп) | — (весь high-stakes, без переключения) |
| 4 Документ==экран | **Opus** | high | опц. 1×↓ **Sonnet/medium** на пакетную типизацию сигнатур `download*` |
| 5 Состояние | **Opus** | high | 1×↓ **Sonnet/medium** на мёртвый код/SWR/tech-auth (после фабрики+migrate на Opus) |
| 6 Фронтенд/дедуп | **Sonnet** | high | 1×↑ **Opus/high** на `code-review` + проверку корректности мемоизации |

**Стандарт процесса:** task-spec и промпт КАЖДОЙ фазы обязаны нести строку «Модель/эффорт» и, при
смешанных этапах, маркер `⏸️ ПЕРЕКЛЮЧЕНИЕ`. Extra-эффорт применять точечно (дорогой) — только на самом
сложном reasoning; там где есть golden-сетка, `high` достаточно.

---

## Фаза 0 — Гигиена и разблокировка гейтов · риск: минимальный · всё **[=]** · ✅ ЗАКРЫТА (2026-07-13, feat 006 — commits 1a6961a, 40c1947; formula-verifier + code-review PASS)

**Цель:** включить настоящие проверки, чтобы весь дальнейший рефактор шёл под автоматической защитой.
**Предусловия:** нет. Можно стартовать немедленно. **task-spec:** [phase-0-task-spec.md](phase-0-task-spec.md).

- **[=]** Закрыть 6 ошибок `tsc --strict` (`tsc-strict-only-6-errors-measured`, `agency-dead-literal-loom-typo`,
  `strictnullchecks-hides-calc-null-hazards`): `'Лoom'`→`'Лом'`; `rawValue.result ?? null` ×3;
  `pg ?? ''`; ref-тип в `shared.tsx:1111`. Все — поведение-эквивалентные.
- **[=]** `tsconfig`: включить `noImplicitAny` (0 стоимости) → затем `strictNullChecks` → затем
  `strict:true`; убрать echo-заглушку `typecheck` (`noimplicitany-free-but-explicit-any-invisible`).
- **[=]** ESLint flat-конфиг: `react-hooks/exhaustive-deps=error` (страж расчёта), `no-restricted-*`
  на DOM-мутации и нативные `alert/confirm/prompt/addEventListener`, `no-explicit-any=warn` (baseline
  `documents.tsx`) (`eslint-minimal-flat-config-for-stack`).
- **[=]** Установить `vitest`, реальный `test`-скрипт (`toolchain-stubbed-no-runner`).
- **[=]** CI: заменить echo-заглушки на реальные `typecheck:strict`/`lint`/`vitest`; гейты
  блокирующие (без `allow_failure`-ramp) (`ci-check-test-stubs-real-wiring-plan`).
- **Quick wins [=]:** `SCRIPT_URL`→`import.meta.env` (fallback на текущее); единый источник пароля
  (`App.tsx` импортирует `TECH_PASSWORD`) (`api-url-hardcoded-secret-in-bundle`); удалить мёртвое —
  `isLoading` (`loading-state-unused`), решить судьбу листа `Metal` (`metal-sheet-fetched-unused`).

**Выход:** зелёные реальные `typecheck:strict` + `lint` + раннер тестов в CI; endpoint конфигурируем через env.

> **Выполнено (2026-07-13):** `allow_failure` снят — гейты `check`/`test` блокирующие. Впредь CI-гейты
> вводятся сразу блокирующими (ramp не нужен; обоснование — `docs/testing-baseline.md`).

---

## Фаза 1 — Заморозка поведения (golden-master) · риск: низкий · **[=]** · ✅ ЗАКРЫТА (2026-07-13, feat 007 — 97 тестов зелёные, детерминированные; posttool-check активирован) · task-spec: [phase-1-task-spec.md](phase-1-task-spec.md)

**Цель:** сделать регрессию ловимой ДО правок расчёта. **Предусловие:** Фаза 0 (раннер vitest).
**Блокирует:** все расчётные рефакторы (Фазы 2–4).
**Зависимость:** нужен реальный снимок `ApiDataSnapshot` (боевой кэш/выгрузка) для воспроизводимого golden.

- **[=]** Юнит-тесты чистых хелперов: `parseNum`/`parsePercent`/`parseUserInputPercent`/`parseRuDate`/
  `isNotZeroGroup`/`format*` (`pure-helpers-testable-now`). Заодно закрепить инвариант единиц процентов
  (решение №5).
- **[=]** Закрепить фикстуру `tests/fixtures/snapshot-YYYY-MM-DD.json` (сырой `ApiDataSnapshot` через
  `buildApiSnapshotFromRawMatrices`) (`no-golden-master-snapshot-pinning`).
- **[=]** Характеризационные снапшоты текущих чисел (через рендер/стор — до извлечения ядра) по
  приоритету риска: полный `dealCalculations` со скорингом (по 1 сценарию на вкладку из
  `test-scenarios.md`) → обратная маржа `applyMassAction` → характеристика «документ vs экран»
  (заморозить текущее расхождение как факт) (`golden-coverage-priority`).

**Выход:** зелёный golden-master на замороженной фикстуре. Активировать Фазу 1 хука `posttool-check`
(авто-`typecheck:strict`).

---

## Фаза 2 — Чистое расчётное ядро `src/calc.ts` · риск: средний (под golden) · **[=]** · ✅ ЗАКРЫТА (2026-07-14, фича 008-calc-core — 6 шагов, golden 20/20 бит-в-бит, снапшоты не тронуты; +59 юнит-тестов calc.ts; typecheck:strict/lint/test зелёные) · task-spec: [phase-2-task-spec.md](phase-2-task-spec.md)

**Цель:** единый источник истины расчёта; тестируемость; убрать формулы из редьюсеров/документов.
**Предусловие:** Фаза 1. **Порядок извлечения** (от безопасного к рискованному, `safe-extraction-order`):

1. **[=]** `ClientEditBlock` → `shared.tsx` (нулевой риск) (`client-edit-block-triplicated-identical`).
2. **[=]** Чистые примитивы → `calc.ts`/`shared`: `clampLoss`, `metalPricePerGram`, `getBasePurity`,
   `getNds`, `extractNumberFromCell`, `buildRowKey`; заменить все копии
   (`safeloss-metalprice-copy-expression`, `extract-number-and-import-cloned`). Покрыть тестами.
3. **[=]** `buildScoringMap`/`pickTier`/`computeEvalSum`/`buildWeightedPriceMap`/`buildTrancheSchedule` —
   заменить **все ≥6 вхождений**, включая `priceListTable` (`scoring-logic-triplicated`,
   `scoringmap-build-block-quadruplicated`, `pricelist-scoringpivot-shared-skeleton`,
   `tranche-schedule-loop-duplicated`).
4. **[=]** `buildCalculatorRows(exportData, opts)` — три вкладки зовут с разными флагами
   (`calculatorrows-triplicated-identical`).
5. **[=]** Три **раздельные** чистые `computeWholesaleDeal`/`computeContractDeal`/`computeAgencyDeal`
   в `calc.ts`; `useMemo` делегирует. **НЕ** сливать в единый параметризованный проход — сохранить
   двухпроходность Agency, корзину/`metalDeltas` Опта (`no-pure-calc-layer`, `calc-locked-in-usememo`,
   `agency-twopass-share-weighting-must-stay`).
6. **[=]** Обратные формулы (`discountForTargetMargin/Price`, `goldPrice`) → `calc.ts`; редьюсеры
   делегируют (`formulas-in-zustand-reducers`, `crossstore-goldprice-getstate`).

**Выход:** все формулы вызываемы/тестируемы; golden зелёный (сверка бит-в-бит); юнит-тесты на `calc.ts`.

---

## Фаза 3 — Починка подтверждённых багов расчёта · риск: средний · **[Δ]** (task-spec) · ✅ ЗАКРЫТА (2026-07-17, фича 009-calc-bugfixes — 5 фиксов, коммит по фиксу; golden: изменён только `reverse-margin.snap` (Агент), остальные байт-в-байт; +12 юнит-тестов (172 всего); typecheck:strict/lint/test зелёные; гейты /speckit-analyze + formula-verifier + code-review — PASS) · task-spec: [phase-3-task-spec.md](phase-3-task-spec.md)

**Цель:** устранить краевые `NaN`/искажения денег. **Предусловие:** Фаза 2 (формулы вынесены и покрыты).

- **[Δ]** Фолбэк НДС Агента `||1.2` (`agency-nds-no-fallback`, `inconsistent-clamp-nds-guards`).
- **[Δ]** Унифицировать клэмп скидки к `Math.min(x,1)` во всех трёх (убрать `Math.max(0,…)` в
  Подряде/Агенте — по решению №1 отрицательная скидка допустима везде); ограничить ручной ввод сверху
  `≤1` (`manual-discount-unclamped`).
- **[Δ]** Двусторонний `clampLoss [0, 0.9999]` (`safeloss-one-sided-clamp`).
- **[Δ]** Единая политика `NaN` в `totalMetrics` (после устранения источников — убрать `||0`)
  (`totalmetrics-nan-posture-divergence`); дедуп virtual-НДС Подряда (`contract-virtual-nds-divergence`).
- **[=]** Задокументировать инвариант единиц процентов рядом с `parsePercent` (`parsepercent-ambiguous-at-one`).

**Выход:** нет путей к тихому `NaN`; golden-эталон обновлён под новое (осознанное) поведение.

---

## Фаза 4 — «Документ == экран» + шапка условий прайса · риск: средний · **[Δ]** · ✅ ЗАКРЫТА (2026-07-18, фича 010-doc-single-source — 6 частей A→F, под-коммит на часть; golden: dealCalculations/edge-cases/document-payload изменены ТОЛЬКО добавлением ключей baseSum/basePriceDisplay/pricePerGram (+Подряд virtualRevenue/virtualRowMargin) и аргумента markupPrice, значения существующих величин байт-в-байт, reverse-margin не тронут; +13 юнит-тестов (185 всего); documents.tsx без арифметики и без any (no-explicit-any:error); typecheck:strict/lint/test зелёные; гейты /speckit-analyze + formula-verifier + code-review — PASS) · task-spec: [phase-4-task-spec.md](phase-4-task-spec.md)

**Цель:** документы только форматируют готовые поля; убрать расхождения вывода. **Предусловие:** Фаза 2.

- **[Δ]** Добавить в `CalcResult` явные поля `baseSum`/`basePriceDisplay`/`pricePerGram`; документы
  читают их, без арифметики. Базовая цена прайса — **без наценки** (решение №2): PDF привести к
  экрану/XLSX (`doc-recompute-divergence`, `pricelist-base-price-pdf-vs-screen-xlsx`,
  `doc-recomputes-base-sum-work`, `doc-basesum-negative`).
- **[Δ]** Новая мини-фича: **шапка прайса** с явным текстом условий и наценки
  («Условия: Отсрочка N дней, наценка X%») — раскрывает наценку, скрытую в `finalPrice` (решение №2).
- **[Δ]** Единое округление денег в `calc`; документы/экран только форматируют (`rounding-only-in-pdf`).
- **[=]** Единое представление скидки (доля + `numFmt '0.0%'` / `formatPercent`) (`discount-representation-pdf-vs-xlsx`).
- **[=]** `resolveLossBg()` + именованные константы цветов; логику Опт(3)/остальные(2) оставить как есть —
  различие корректно (`loss-highlight-logic-diverges`).
- **[=]** Типизировать сигнатуры `download*` реальными `TableRowData[]`/`ScoringPivot` вместо `any`
  (`no-shared-calc-contract-any`, `implicit-any-tab-doc-contract`, `documents-any-boundary-untestable`,
  `calc-object-implicit-any-contract`); включить eslint `no-explicit-any=error` на дотипизированных файлах.
- **[Δ]** Единый `buildRowKey` в импорте/шаблоне; при `notFound` логировать конкретный ключ
  (`metal-split-roundtrip-fragile`). Пустой `result` формулы — оставить тихий `0` (решение №4).
- **[Δ]** **Долг Фазы 3** (code-review should-fix): вынести `virtualRevenue`/`virtualRowMargin` в
  `ContractCalcResult`, сводку Подряда считать из них — дедуп построчной формулы virtual-выручки (смена
  формы `CalcResult`, поэтому здесь). Заметка владельцу: экстремальная наценка на крае `target=0.99`
  (≈ −85400%) корректна по решению №1; опц. UX-гард — не обязателен в этой фазе.

**Выход:** golden документа == golden экрана; граница документов без `any` под strict.

---

## Фаза 5 — Состояние, поток данных, устойчивость · риск: средний · смешанное · ✅ ЗАКРЫТА (2026-07-18, фича 011-state-resilience — 6 частей A→F, под-коммит на часть; расчёт НЕ тронут → golden байт-в-байт (`git diff __snapshots__` пуст, reverse-margin включ.); +42 store/integration-теста (232 всего); Opus/high на A–D, ⏸️→Sonnet/medium на E–F; гейты /speckit-analyze + formula-verifier + code-review — PASS) · task-spec: [phase-5-task-spec.md](phase-5-task-spec.md)

**Предусловие:** Фаза 2 (фабрика стора удобнее после выноса формул).

**Итог (что сделано):**
- **A [=]** Единый `fetchAllSheets` в `shared` (копия из `App.tsx` удалена; всегда `throw`, mount
  оборачивает `catch`); терм-дефолт лениво во вкладке (фетчер не пишет `globalPaymentTerm`).
- **B [=]** Фабрика `createDealStore<TState,TRowInput>`: 3 стора — тонкие обёртки; каркас
  (past/future/undo/redo/pushHistory/applyGlobalMass/pruneOrphans) дословно; split-zustand+persist.
- **C [Δ]** `persist` `partialize` (не персистить `past/future`) + частичный `migrate` (сохранить
  активную сделку, сбросить несовместимое) + `merge` (пустая история при любой гидрации); `pruneOrphans`
  once-on-load во вкладках; `appStore.partialize` — `isTechAuth` вне persist, `activeTab='tech'→wholesale`.
- **D [Δ]** Хук `useDealActions.handleResetAll` — рефетч справочников **везде** (решение №3; Опт добавлен);
  профиль затирается намеренно.
- **E [=]** SWR: `SheetsFetchError{failed:{sheet,status}[]}` вместо `every(res.ok)`; один retry+backoff
  (сетевой сбой); `AbortController` (signal → fetch, mount-abort в cleanup); ревалидация по фокусу окна
  (`window.addEventListener('focus')` в `useEffect`, НЕ `document.*`).
- **F [Δ]** Tech-auth session-only (`isTechAuth` вне persist); `requestTechAccess` + `TechAuthProvider`
  (форма пароля) вместо `window.prompt/alert`; `eslint-disable no-restricted-globals` снят.

**Долг закрыт:** `deal-store-boilerplate-x3`, `persist-no-migrate-deal-stores`, `dup-fetchallsheets-divergent`,
`fetch-knows-wholesale-store`, `massaction-handlers-cloned-resetall-diverges`, `swr-onmount-only-no-revalidate`,
`stale-rowinputs-on-grouping-change`, `tech-auth-persisted-two-paths`.

**Историческое описание (план):**

- **[Δ]** `migrate` для 3 deal-сторов + `appStore`; чистить `past/future` при смене версии
  (`persist-no-migrate-deal-stores`).
- **[=]** Фабрика `createDealStore` (undo/redo/history/mass-actions); клэмп/НДС становятся общими
  (`deal-store-boilerplate-x3`).
- **[=]** Единый `fetchAllSheets` в `shared`; `App` импортирует; унифицировать `throw`
  (`dup-fetchallsheets-divergent`). Убрать инициализацию терма из фетчера (`fetch-knows-wholesale-store`).
- **[Δ]** Унифицировать `handleResetAll` — рефетчить справочники **везде** (решение №3;
  `massaction-handlers-cloned-resetall-diverges`).
- **[=]** SWR: ревалидация по фокусу (через `useEffect`) + один retry/backoff + `AbortController` +
  диагностика по листам вместо общего `every(res.ok)` (`swr-onmount-only-no-revalidate`).
- **[=]** `partialize` (не персистить `past/future`) + фильтр осиротевших `rowInputs`
  (`stale-rowinputs-on-grouping-change`).
- **[Δ]** Тех-авторизация: session-only (исключить `isTechAuth` из persist), единый путь входа,
  заменить нативные `prompt/alert` на форму/`GlobalConfirm` (`tech-auth-persisted-two-paths`).

---

## Фаза 6 — Фронтенд: производительность и де-дуп UI · риск: низкий–средний · **[=]** · ✅ ЗАКРЫТА (2026-07-18, фича 012-frontend-perf — 7 под-коммитов F1→A→C→B→D→E→F-rest + фиксы code-review; расчёт НЕ тронут → golden изменён ТОЛЬКО удалением неиспользуемого ключа `basePriceDisplay` (31 строка, 0 сдвигов значений/добавлений); typecheck:strict/lint/test (232) зелёные; нет `document.addEventListener`/`activeElement` в src/ и снятых `eslint-disable`; гейты /speckit-analyze + formula-verifier + code-reviewer — PASS; **ручной стендовый smoke — за человеком** (перф/рендер/сеть golden не покрывает)) · task-spec: [phase-6-task-spec.md](phase-6-task-spec.md)

**Предусловие:** Фаза 1 (визуальный smoke/golden); лучше после Фазы 2. Требует визуальной сверки.

- **[=]** `columnHelper` на уровень модуля + убрать лишний dep `totalMetrics` → колонки реально
  мемоизируются (`columnhelper-recreated-defeats-columns-memo`, `columns-spurious-totalmetrics-dep`).
- **[=]** Дополнить компаратор `MemoizedTableRow` полем `isPromoApplied` (или render-fingerprint)
  (`memoized-row-omits-ispromo-applied`).
- **[=]** Декомпозиция монолита: memo presentational-компоненты (`DealHeaderBar`/`ClientProfilePanel`/
  `DealSidebar`/модалки) (`monolith-inline-jsx-consts`).
- **[=]** Фабрика `createMemoizedRow` + общие фабрики колонок (`memoized-tablerow-structural-clone-x3`,
  `input-columns-isomorphic-jsx` — фабрики колонок помечены как трение с «логикой вкладки»; согласовать
  с владельцем кода, иначе вынести только className-константы + bind-хелпер).
- **[=]** `UiPopover`/`UiListbox(multiple)` вместо нативного `mousedown` в меню металлов ×3
  (`native-mousedown-listener-metal-menu`); `handleWheel` на React-фокус (`wheel-handler-reads-document-activeelement`).
- **[=]** Индикация импорта XLSX + защита от повторного клика (`xlsx-import-blocks-ui-no-feedback`);
  починить или удалить `isModalReady` (`ismodalready-deferred-render-broken`).
- **[=]** `basePriceDisplay`-cleanup: поле в `*CalcResult` вычисляется и покрыто тестом, но **не читается**
  (прайс берёт `avgPrice` своим путём `priceListTable`; поле per-deal-row, прайс per-price-group) — решить:
  убрать как YAGNI или подключить читателя (Фаза 4 code-review nit).
- _(Хук `useDealActions` mass-actions/reset — вынесен в Фазе 5 вместе с унификацией поведения reset,
  чтобы менять поведение один раз, а не в трёх копиях; `massaction-handlers-cloned-resetall-diverges`.)_

---

## Ориентир по эффекту

Снять ~700–900 строк дубля без изменения финансового поведения (кроме согласованных багфиксов Фазы 3–4).
Метрика прогресса консолидации — «строк, идентичных ≥2 вкладкам» до/после. Начинать сближение с пары
Contract↔Agency (максимальное сходство, минимальный риск для уникального Опта).

---

## ✅ Роадмап рефакторинга ЗАВЕРШЁН (2026-07-18)

Все 8 тем архитектурного анализа закрыты (Фазы 0–6, фичи 006–012). Расчётное поведение заморожено
golden-master (Фаза 1) и осталось байт-в-байт на всех последующих фазах, кроме осознанных багфиксов
Фаз 3–4 (обновлённый golden) и удаления мёртвого ключа `basePriceDisplay` в Фазе 6.

**Следующий шаг — вне роадмапа: релиз в upstream** (`ai_dev/transaction-calculator`) при поднятии версии
проекта — MR `origin/main → upstream/main` с приложенными артефактами всех фичей (006–012), гейтами
`/speckit-analyze` + `formula-verifier` + `code-reviewer` и прогоном проверок. До релиза — **ручное
тестирование на стенде** (перф/визуал/сеть/persist), которое golden не покрывает.

## Pre-release closeout (перед релизом в upstream)

Роадмап (8/8) закрыт; из трёх пунктов до релиза — код-таск (013) закрыт, остаются два для человека:

1. **Дед-код гейт — ЗАКРЫТО (2026-07-21, фича [013-dead-code-gate](../specs/013-dead-code-gate/)).**
   `tsconfig.json`: `noUnusedLocals`/`noUnusedParameters` → `true`; `eslint.config.js`:
   `@typescript-eslint/no-unused-vars: error` (`argsIgnorePattern`/`varsIgnorePattern: '^_'`). Закрыты
   20 замеренных находок (импорты `ExportRow`/`ScoringRow`/`parseUserInputPercent` в 3 табах,
   `FloatingFocusManager`/`parsePercent`/`isNotZeroGroup` в shared, локали `paymentScheduleTopContent`,
   параметры `dominantTerm`/`clientInn` в documents) + мёртвый экспорт `TableSkeleton` (`shared.tsx:618`).
   Гейт сверх этого поймал ещё 2 находки (`ContractTab.tsx` мёртвый аккумулятор `totalRevenue`;
   `document-payload.test.tsx` rest-sibling `rawRows`) — закрыты тем же способом. Опц. разовый `npx knip`
   снял 4 мёртвых module-level экспорта `shared.tsx`. golden байт-в-байт неизменен, `typecheck:strict`/
   `lint`/`test` (232) зелёные. Подробности — `docs/testing-baseline.md`.
2. **Ручной smoke на стенде (SC-010).** Переключение промо (не залипает), отзывчивость ввода (Profiler),
   попап металлов, спиннер импорта, модалки; persist-гидрация в живом браузере, сетевая устойчивость
   `fetchAllSheets`, UX формы тех-входа.
3. **Релиз в upstream** (см. выше).

**Виртуализация — доработок НЕ требует:** `VirtualizedTable` + `useVirtualizer` на месте; Фаза 6-A
(стабильный модульный `columnHelper` + минимальные deps) устранила лишнюю пересборку колонок на ввод.
Тюнинг `overscan`/`estimateSize` — только если стендовый smoke выявит лаг на больших прайсах.
