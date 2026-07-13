# Архитектурный анализ «КалькуляторОПТ»

**Дата:** 2026-07-13 · **Статус:** завершён · **Тип:** read-only ревью действующего кода (brownfield).

Анализ покрывает 8 архитектурных измерений и 6 подсистем (~10 500 строк в 9 файлах `src/`).
Метод: по-файловая карта → анализ по измерениям → адверсариальная проверка находок против кода →
синтез. Критичные находки (P0) сверены с кодом вручную построчно. Дорожная карта устранения —
в [refactoring-roadmap.md](refactoring-roadmap.md).

> Это диагностика, а не задача на правку. Любое изменение `src/` идёт через `task-spec` +
> трассировку `REQ → код → проверка`; изменения формул/вывода — под golden-master и с эскалацией
> владельцу продукта (см. CLAUDE.md).

---

## 0. Главный вывод (корневая причина)

Проект функционально богатый и рабочий, но у него один структурный корень, из которого растёт
большинство остальных рисков:

> **Финансовая логика не существует отдельно от React.** Формулы живут внутри `useMemo` в теле
> 2000-строчных компонентов вкладок, часть — в zustand-редьюсерах (`applyMassAction`,
> `calculateGoldPrice`), и ещё раз пересчитываются в `documents.tsx`. Единого чистого расчётного
> слоя нет.

Четыре ветви следствий:

```
Нет чистого расчётного слоя (src/calc.*)
├── Формулы нельзя вызвать без рендера → 0 юнит-тестов на финансовый калькулятор
├── Одна логика скопирована 3–6 раз → копии тихо расходятся (клэмпы, НДС, reset, подсветка)
├── Документы считают сами → «документ ≠ экран» (юридический риск в спецификациях клиенту)
└── Границы на any + strict:false → typecheck/lint/test отключены, гейты не ловят регрессии
```

---

## 1. Ключевые метрики

| Метрика | Значение | Источник |
|---|---|---|
| Строк в `src/` | ~10 462 (9 файлов) | `WholesaleTab` 2228, `ContractTab` 1929, `AgencyTab` 1885, `shared` 2179, `documents` 1679 |
| Механический дубль между 3 вкладками | ~900–1100 строк (~15–18%) | `consolidation-share-quantified` |
| Ошибок `tsc --noEmit` (текущий `strict:false`) | **1** (мёртвый `'Лoom'`) | замер |
| Ошибок `tsc --noEmit --strict` | **6**, все тривиальные | замер, совпало с `testing-baseline.md:11` |
| Юнит-тестов | **0** (`test`/`lint`/`typecheck` = echo-заглушки) | `package.json:11-14` |
| Явных `any` | 44 (37 в `documents.tsx`) | `noimplicitany-free-but-explicit-any-invisible` |

Важный вывод по типам: долг **мал** — 6 конкретных строк, из них 5 однострочные. Зелёный
`typecheck:strict` достижим за 1–2 дня, значит гейт можно включить рано. `noImplicitAny` включается
бесплатно (0 ошибок), но не закрывает 44 явных `any` на границе «вкладка↔документ» — там нужна
типизация сигнатур + eslint.

---

## 2. Находки по темам

Обозначения severity: **crit** / **high** / med / low. В скобках — стабильный id находки.

### A. Корректность финансового расчёта (P0)

| Sev | Где | Суть |
|---|---|---|
| high | `shared.tsx:1853,1856` | Агентский `applyMassAction` делит на НДС **без фолбэка** `\|\|1.2` (в Опте/Подряде фолбэк есть). Пустой справочник НДС → `Infinity`→`NaN`; гард `if(Rw>0)` не ловит `Infinity`. Скидка всех строк = `"NaN"` (`agency-nds-no-fallback`, `inconsistent-clamp-nds-guards`) |
| high | `shared.tsx:1407` vs `1628,1864` + `2084` | Клэмп скидки рассинхронен между вкладками; ручной ввод (`parseUserInputPercent`) не ограничен сверху → ввод «150» даёт скидку 1.5 → **отрицательная сумма сделки** (`manual-discount-unclamped`) |
| med | `AgencyTab.tsx:494,600`; `ContractTab.tsx:411` | `safeLoss` обрезает только `loss>=1`; отрицательные потери и значения у самой 1 искажают металл-компенсацию (`safeloss-one-sided-clamp`) |
| med | `documents.tsx:114,649` | `baseSumTotal = sumDeal/(1-finalDiscount)` защищён только от `==0`; при `finalDiscount>1` даёт мусор в документе (`doc-basesum-negative`) |
| med | `ContractTab.tsx:543` | `totalMetrics` пересчитывает virtual-выручку с сырым НДС (гард `>0` обнуляет работу), расходясь с построчным `\|\|1.2` (`contract-virtual-nds-divergence`) |
| low | `AgencyTab.tsx:682-691` vs `WholesaleTab.tsx:701` | Agency страхует агрегаты `\|\|0`, Опт/Подряд — нет: один `NaN` отравит весь итог (`totalmetrics-nan-posture-divergence`) |
| low | `shared.tsx:2072,2077` | `parsePercent` угадывает единицы по величине, неоднозначен на `1.0`. **По контракту данных (см. §3) риск не реализуется** — понижено до «задокументировать инвариант» (`parsepercent-ambiguous-at-one`) |

### B. «Документ == экран» (P0)

| Sev | Где | Суть |
|---|---|---|
| high | `documents.tsx:254` vs `810` / `WholesaleTab.tsx:2166` | Базовая цена прайса Опт: PDF наценивает `avgPrice*(1+markupPrice)`, а экран и XLSX — сырой `avgPrice`. PDF-колонки «база» и «итог» несовместимы (`pricelist-base-price-pdf-vs-screen-xlsx`, `doc-recompute-divergence`) |
| high | `documents.tsx:114,314,485,1040,1402` | Документы **пересчитывают** базовую сумму/работу вместо готового поля из `dealCalculations` — реконструкция хрупкая, поля нет в `CalcResult` (`doc-recomputes-base-sum-work`) |
| high | `documents.tsx:150,210,829` | Граница «вкладка↔документ» полностью на `any` → переименование поля формулы молча даёт `undefined→NaN` в документе (`no-shared-calc-contract-any`, `documents-any-boundary-untestable`) |
| med | `documents.tsx:121,123,655,674` | Округление только в документе и по-разному: PDF `Math.round`, XLSX `numFmt`, экран `formatMoney` → итог может разойтись на ±1 ₽ (`rounding-only-in-pdf`) |
| med | `documents.tsx:918-920` vs `1283,1611` | Подсветка убыточности: у Опта 3 ветки фона, у Подряда/Агента 2. **Это корректно** — акций (`isPromoApplied`) у Подряда/Агента нет вовсе; осталась только косметика (вынести `resolveLossBg` + константы цветов) (`loss-highlight-logic-diverges`) |
| med | `documents.tsx:971` / `WholesaleTab.tsx:1087` | Разбор металла `split(' ')` в шаблоне импорта завязан на формат ключа строки, молча дефолтит Золото/585 (`metal-split-roundtrip-fragile`) |
| low | `documents.tsx:122,667,811,1181` | Скидка выводится тремя способами (текст `*100`, число `*100`+numFmt, доля+`0.0%`) — риск ×100 (`discount-representation-pdf-vs-xlsx`) |

### C. Архитектура расчёта — нет чистого слоя (корень)

| Sev | Где | Суть |
|---|---|---|
| crit | `WholesaleTab.tsx:465-689` и ан. | Ядро расчёта заперто в `useMemo`, читает замыкание, не аргументы → юнит-тест невозможен без рендера (`calc-locked-in-usememo`, `no-pure-calc-layer`) |
| high | `shared.tsx:1377-1418,1591-1638,1831-1874,1743` | Обратные формулы (скидка под целевую маржу) и цена золота — в zustand-редьюсерах, а не в `useMemo`; двойное местоположение логики (`formulas-in-zustand-reducers`, `store-formulas-untyped-contract`) |
| high | `WholesaleTab.tsx:484-494,831-841` + экспорт | Логика скоринга (`scoringMap`+подбор тарифа) продублирована ≥6 раз (`scoring-logic-triplicated`, `scoringmap-build-block-quadruplicated`) |
| med | `shared.tsx:1743-1750` | `calculateGoldPrice` читает `useApiStore.getState()` внутри редьюсеров Agency — скрытая нереактивная связка сторов (`crossstore-goldprice-getstate`) |

### D. Тестируемость и golden-master

| Sev | Где | Суть |
|---|---|---|
| high | `package.json:11-14` | Нет раннера: `test/lint/typecheck` = echo, vitest не установлен, `tests/` нет (`toolchain-stubbed-no-runner`) |
| high | `docs/test-scenarios.md`; `shared.tsx:141-147` | Golden-master невоспроизводим — нет замороженной фикстуры `ApiDataSnapshot` (прайс/скоринг меняются ежедневно) (`no-golden-master-snapshot-pinning`) |
| med | `shared.tsx:2062-2095` | Чистые парсеры/форматтеры уже экспортированы и готовы к тестам — самый дешёвый первый заход (`pure-helpers-testable-now`) |
| med | — | Приоритет покрытия: сперва нелокальный скоринг (Pass1/Pass2), обратная маржа, документ≠экран (`golden-coverage-priority`) |

### E. Типобезопасность, тулинг, CI-гейты

| Sev | Где | Суть |
|---|---|---|
| high | замер | `tsc --strict` = ровно 6 тривиальных ошибок; зелёный `typecheck:strict` в 1–2 дня (`tsc-strict-only-6-errors-measured`) |
| high | `documents.tsx` (37 `any`) | `noImplicitAny` бесплатен, но 44 явных `any` на границе документов strict НЕ видит — нужна типизация сигнатур + eslint `no-explicit-any` (`noimplicitany-free-but-explicit-any-invisible`) |
| high | `WholesaleTab.tsx:1048` и ан. | `strict:false` скрывает `strictNullChecks`: пустой `result` формулы при импорте молча → `0` (занижение сделки) (`strictnullchecks-hides-calc-null-hazards`) |
| high | нет `eslint.config.*` | ESLint не настроен; `react-hooks/exhaustive-deps` — страж №1 расчёта (весь расчёт в `useMemo` с ручными deps) (`eslint-minimal-flat-config-for-stack`) |
| high | `.gitlab-ci.yml:84-95` | Стадии `check`/`test` гоняют echo-заглушки → гарантированно ложно-зелёный CI (`ci-check-test-stubs-real-wiring-plan`) |
| med | `AgencyTab.tsx:875` | Мёртвый литерал `'Лoom'` (латинские o) — единственная ошибка текущего tsc; замаскирован дублирующим `\|\| 'Лом'` (`agency-dead-literal-loom-typo`) |
| med | `.claude/settings.json` | Хук `posttool-check` скопирован, но не подключён; активировать двухфазно (typecheck → golden) (`posttool-check-activation-precise-gate`) |

### F. Дублирование между вкладками

| Sev | Где | Суть |
|---|---|---|
| high | `WholesaleTab.tsx:1390-1434` vs `ContractTab.tsx:1189` | `handleResetAll` **поведенчески разошёлся**: Подряд/Агент рефетчат справочники при сбросе, Опт — нет (`massaction-handlers-cloned-resetall-diverges`) |
| high | `.../:319-372,:274-325,:343-393` | `calculatorRows` — Contract/Agency байт-в-байт клоны, Wholesale отличается лишь фильтром серебро/бриллианты (`calculatorrows-triplicated-identical`) |
| high | `App.tsx:141-195` vs `shared.tsx:2125-2179` | Две копии `fetchAllSheets` с разной семантикой ошибок (mount глотает, refresh бросает) (`dup-fetchallsheets-divergent`) |
| med | — | `MemoizedTableRow` (`-x3`), `extractNumberFromCell` (`-x3`), `ClientEditBlock` (`-x3`), входные колонки, `priceListTable`/`scoringPivot`, цикл траншей, `safeLoss`/цена металла — изоморфные копии (`memoized-tablerow-structural-clone-x3`, `extract-number-and-import-cloned`, `client-edit-block-triplicated-identical`, `input-columns-isomorphic-jsx`, `pricelist-scoringpivot-shared-skeleton`, `tranche-schedule-loop-duplicated`, `safeloss-metalprice-copy-expression`) |
| med | — | Каркас deal-стора (undo/redo/history/mass-actions ~200 строк) продублирован ×3 (`deal-store-boilerplate-x3`) |
| low | — | **Границы, которые НЕ сливать:** `dominantTermData` (у Опта построчное условие, у Подряда/Агента глобальное), двухпроходность Agency, `metalDeltas`/двойная корзина Опта (`dominant-term-semantics-must-diverge`, `agency-twopass-share-weighting-must-stay`) |

### G. Состояние, поток данных, persist, сеть, конфигурация

| Sev | Где | Суть |
|---|---|---|
| high | `shared.tsx:1458-1461` и ан. | 3 deal-стора персистятся **без `migrate`** (Опт уже v2) → устаревший localStorage гидрирует несовместимый стейт, ломает undo (`persist-no-migrate-deal-stores`) |
| high | `shared.tsx:192,202`; `App.tsx:96` | Endpoint и «пароль» тех-раздела захардкожены в бандл; пароль сверяется в двух местах с разными источниками (`api-url-hardcoded-secret-in-bundle`) |
| med | `App.tsx:205-207` | «SWR» усечён до one-shot on-mount: нет ревалидации, ретраев, `AbortController`; `every(res.ok)` роняет всё при любом сбое (`swr-onmount-only-no-revalidate`) |
| med | `App.tsx:144,180-183` | Общий загрузчик знает про `useWholesaleStore` (инициализирует терм только Опту) (`fetch-knows-wholesale-store`) |
| med | `shared.tsx:1337,1355-1375` | Осиротевшие `rowInputs` при смене группировки копятся в persist и «оживают» (`stale-rowinputs-on-grouping-change`) |
| med | `shared.tsx:1223,1238` | `isTechAuth` персистится + два рассинхронизированных пути входа с нативными `prompt/alert` (`tech-auth-persisted-two-paths`) |
| med | `shared.tsx:1295,1501,1734` | `applyMassAction` принимает `dealCalculations: Record<string,any>` — неявный контракт формы calc (`calc-object-implicit-any-contract`) |
| low | `shared.tsx:1151` | Флаг `isLoading` выставляется, но нигде не читается (`loading-state-unused`) |
| low | `shared.tsx:2137` | Лист `Metal` фетчится (1 из 5 запросов), но не используется ни одной вкладкой (`metal-sheet-fetched-unused`) |

### H. Фронтенд: производительность, мемоизация, конвенции

| Sev | Где | Суть |
|---|---|---|
| high | `WholesaleTab.tsx:1153,1358` | `createColumnHelper()` в теле рендера → `columns` useMemo инвалидируется **на каждый keystroke** (`columnhelper-recreated-defeats-columns-memo`) |
| high | `WholesaleTab.tsx:148-167` | Ручной компаратор `MemoizedTableRow` не сверяет `isPromoApplied` → залипший бейдж «Акция/Скор» и фон (`memoized-row-omits-ispromo-applied`) |
| med | `WholesaleTab.tsx:1358` | Лишний dep `totalMetrics` у `columns` (только в Опте) усиливает пересборку (`columns-spurious-totalmetrics-dep`) |
| med | `WholesaleTab.tsx:1436-1548` | ~740 строк JSX инлайн-константами в теле компонента — пересобираются на каждый ввод (`monolith-inline-jsx-consts`) |
| med | `WholesaleTab.tsx:251-259` и ан. | Меню металлов через нативный `document.addEventListener('mousedown')` ×3 — **нарушение** правила «только JSX-события» при готовом `UiPopover` (`native-mousedown-listener-metal-menu`) |
| med | `WholesaleTab.tsx:1058-1118` | Импорт XLSX блокирует поток без индикации и защиты от повторного клика (у экспорта спиннеры есть) (`xlsx-import-blocks-ui-no-feedback`) |
| low | `WholesaleTab.tsx:236-240` | `isModalReady` — сломанный мёртвый перф-костыль (после 1-го открытия навсегда true) (`ismodalready-deferred-render-broken`) |
| low | `shared.tsx:691-703` | `handleWheel` читает `document.activeElement` вместо React-фокуса (`wheel-handler-reads-document-activeelement`) |

---

## 3. Разрешённые эскалации (решения владельца продукта, 2026-07-13)

1. **Отрицательная скидка — допустима на всех трёх вкладках.** Клэмп унифицировать к
   `Math.min(x, 1)` (только верхняя граница), убрать нижний `Math.max(0, …)` в Подряде/Агенте.
2. **Базовая цена прайса — без наценки.** PDF привести к экрану/XLSX (сырой `avgPrice`).
   Дополнительно: **условия и наценку вынести в шапку прайса** явным текстом
   («Условия: Отсрочка 30 дней, наценка 7%»).
3. **Сброс сделки** — рефетчить справочники **во всех** видах сделок (Опт добавить рефетч).
   Затирание общего профиля клиента при сбросе — **намеренно** (не находка).
4. **Импорт: пустой `result` формулы — оставить тихий `0`** (без предупреждения). Фикс — только
   типобезопасный (сохраняет поведение).
5. **Единицы процентов в Google Sheet:** хранятся как `"25%"`, теоретически возможна доля `"0.25"`,
   но **никогда** голое число `"25"`. Значит эвристика `parsePercent` **безопасна** — задокументировать
   инвариант, код не менять.

---

## 4. Что НЕ трогать при консолидации (осознанные различия домена)

- Условие оплаты: в Опте **построчное** (`dominantTermData` = argmax по `sumDeal`), в Подряде/Агенте
  **глобальное**. Не сливать в один хелпер.
- Двухпроходность и per-share взвешивание Agency; двойная корзина бриллиантов и `metalDeltas` Опта —
  структурно уникальны, оставить тремя раздельными чистыми функциями `computeXxxDeal`, а не единым
  параметризованным проходом.
- Промо-ветка подсветки — только Опт (у Подряда/Агента нет механизма акций).

---

## 5. Полный перечень находок

71 находка собрана в ходе анализа (8 измерений × верификация). Сгруппированный список — в §2 выше.
Дорожная карта устранения с приоритетами, зависимостями и пометкой «сохраняет/меняет поведение» —
[refactoring-roadmap.md](refactoring-roadmap.md).
