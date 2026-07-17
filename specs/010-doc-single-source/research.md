# Research: «Документ == экран» + шапка условий прайса (Фаза 4)

**Дата:** 2026-07-17 · Фича `010-doc-single-source` · Основано на карте кода (explorer) + чтении
`calc.ts`, `documents.tsx`, трёх `*Tab.tsx`, golden-тестов.

Цель — снять неопределённости spec.md перед data-model и tasks. Формат: Decision / Rationale /
Alternatives.

---

## R1. Два независимых пути данных документа (ключевой факт)

**Decision:** Документы кормятся из ДВУХ разных структур, и части A–F бьют по разным путям:

1. **Спецификация + Внутреннее согласование** ← `TableRowData[]` (= `CalculatorRowData & { calc: CalcResult }`),
   т.е. напрямую результат `dealCalculations`/`compute*Deal`. Сюда идут поля части A (`baseSum`,
   `basePriceDisplay`, `pricePerGram`).
2. **Прайс-лист** ← отдельный `priceListTable` useMemo в каждой вкладке (тип `PriceListRow`). Это
   САМОСТОЯТЕЛЬНЫЙ проход по `exportData` (не производный от `dealCalculations`), использующий общие
   `buildScoringMap`/`pickTier` из `calc.ts`, но со своей арифметикой `avgPrice`/`scoringDiscount`/
   `finalPrice`.

**Rationale:** Баг `pricelist-base-price-pdf-vs-screen-xlsx` (`documents.tsx:254`) живёт в пути №2, а
`doc-recomputes-base-sum-work` (`:114`,`:649`) — в пути №1. Их нельзя чинить одним полем.

**Alternatives considered:** Слить `priceListTable` в `dealCalculations` — отвергнуто: это разные
агрегаты (прайс = каталог по группам; сделка = активные строки с массой), слияние = риск для Опта и вне
объёма Фазы 4 (дедуп — Фаза 6). Оставляем два пути, но выравниваем представление.

---

## R2. Источник наценки/условия для шапки прайса (REQ-4.3)

**Decision:**
- **Опт:** активное условие = `globalPaymentTerm || terms[0]['Условия']`; наценка =
  `parsePercent(termObj['НаценкаЦена'])` того же терма. Уже вычисляется внутри `priceListTable`
  (`WholesaleTab.tsx:542-544`) — вынести это значение в шапку.
- **Агент:** активное условие = `activeGlobalTerm`; наценка = `НаценкаЦена` терма (Договор='Агентский').
  Уже считается как `termMarkup` (`AgencyTab.tsx:533-537`). `activeGlobalTerm` уже передаётся в
  `downloadAgencyPriceList*`.
- **Подряд:** наценки и условия оплаты НЕТ (нет `globalPaymentTerm`, нет `НаценкаЦена`). Шапка Подряда
  **без строки наценки** (решение владельца-проксирующего, 2026-07-17): раскрывать нечего — прайс
  Подряда уже показывает сырую цену работы. Существующая шапка («База для расчёта скидки, г») сохраняется.

**Rationale:** Наценка раскрывается там, где она реально спрятана в `finalPrice` (Опт/Агент). У Подряда
`finalPrice = avgPrice*(1-disc)` без наценки → «наценка 0%» вводила бы клиента в заблуждение.

**Alternatives considered:** «наценка 0%» на Подряде ради буквального единообразия трёх выводов —
отвергнуто владельцем. Эскалация — не нужна: источник однозначен, N/A Подряда задокументирован.

**Передача в документ:** добавить в шапку прайса Опт/Агент явную наценку. Опт: `downloadPriceListPDF/XLSX`
сейчас принимают `(data, paymentTerm, evalSum)` — добавить `markupPrice: number`. Агент:
`downloadAgencyPriceList*` принимают `(data, paymentTerm, evalSum, clientName, clientInn)` — добавить
`markupPrice`. Значение берётся из уже вычисленной в `priceListTable` наценки (вынести в переменную
уровня вкладки или вернуть из useMemo рядом с таблицей).

---

## R3. Определения полей части A (REQ-4.1) по вкладкам

**Decision:** Добавить в `*CalcResult` (считать в `compute*Deal`, полная точность, БЕЗ округления):

| Поле | Опт (`CalcResult`) | Подряд (`ContractCalcResult`) | Агент (`AgencyCalcResult`) |
|---|---|---|---|
| `baseSum` | сумма до скидки: `massPlan>0 ? massDeal*avgPrice*(1+markupPrice) : sumPlan*(1+markupPrice)` (= `sumDeal/(1-activeDiscount)` при disc≠1) | базовая работа: `avgs.avgWorkPrice*massDeal` (то, что документ звал `baseWorkSum`) | базовая работа: `avgs.avgWorkPrice*massDeal` (звалось `baseWorkSum`) |
| `basePriceDisplay` | сырой `avgs.avgPrice` (БЕЗ наценки) | `avgs.avgWorkPrice` (сырая цена работы) | `avgs.avgWorkPrice` |
| `pricePerGram` | `massDeal>0 ? sumDeal/massDeal : 0` (Бриллианты → 0, см. документ `!isDiamond`) | `massDeal>0 ? sumDeal/massDeal : 0` | `massDeal>0 ? workSum/massDeal : 0` (Агент показывает работу за грамм) |

**Rationale:** Ровно те величины, что документы реконструируют сейчас (`documents.tsx:114/121`,
`314/321`, `485/493`, `895`, `1259`, `1586`, `649/655`, `1040`, `1402`). Перенос устраняет дубль и
`any`-дрейф. `baseSum` Опта корректно заменяет `sumDeal/(1-finalDiscount)` и не ломается при
`finalDiscount>1` (корень `doc-basesum-negative` снят — гард не нужен).

**Тонкость (диамант/за-грамм):** `pricePerGram` в документе Опта вычисляется только для не-бриллиантов
(`!isDiamond && massDeal>0`). Признак «бриллиант» = `groupName === 'Бриллианты'` доступен на строке
(`row.groupName`), НЕ в `calc`. Решение: `pricePerGram` в `CalcResult` = чистое `sumDeal/massDeal`
(без знания о бриллианте); документ применяет правило отображения `row.groupName==='Бриллианты' ? null :
calc.pricePerGram`. Это правило ПРЕДСТАВЛЕНИЯ (какой столбец скрыть), а не расчёт — остаётся в документе.

**Alternatives considered:** класть `pricePerGram: null` для бриллиантов в ядре — отвергнуто: «бриллиант»
— свойство строки/представления, ядро не должно знать о столбцах документа.

---

## R4. Долг Фазы 3 — virtual Подряда (REQ-4.6)

**Decision:** Добавить в `ContractCalcResult` поля `virtualRevenue` и `virtualRowMargin` (как у
`AgencyCalcResult`/`CalcResult`). В `computeContractDeal` они уже вычисляются локально
(`calc.ts:772-773`: `virtualRevenue`, `virtualMargin`) — сохранить их в результат через `Object.assign`
и инициализацию. Сводка `ContractTab.tsx:347-350` перестаёт пересчитывать: суммирует
`res.virtualRowMargin` и `res.virtualRevenue + res.massDeal*res.baseMetal`.

**Rationale:** Закрывает `contract-virtual-nds-divergence`-долг (комментарий уже висит на
`ContractTab.tsx:334-335`). На валидной фикстуре `nds>0` → значения идентичны построчному пути →
golden `dealCalculations` Подряда меняется ТОЛЬКО добавлением ключей (значения существующих — без сдвига),
сводный `totalMetrics.virtualProfitability` — без сдвига.

**Alternatives considered:** оставить как есть — отвергнуто (это и есть техдолг, помеченный к закрытию в
Фазе 4 сменой формы `CalcResult`).

---

## R5. Единый money-форматтер и представление (REQ-4.4)

**Decision:**
- `shared.tsx` уже имеет `formatMoney` (currency `₽`, `maximumFractionDigits:0` — округление до рубля) и
  `formatNumStr` (`maximumFractionDigits:2`). Добавить общий **`formatMoneyPlain(val)`** =
  `Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(parseNum(val))` (число с разделителями,
  округление до рубля, без символа) — для табличных денежных ячеек PDF.
- **PDF:** заменить `formatNumStr(Math.round(x))` → `formatMoneyPlain(x)` (убрать `Math.round` из кода —
  округление уходит в форматтер); `formatMoneyPDF(Math.round(x))` → `formatMoneyPDF(x)` (сам
  `formatMoney` уже округляет).
- **XLSX:** значение кладётся сырым, `numFmt '#,##0'` даёт отображение с округлением до рубля — это уже
  «слой представления Excel», оставляем.
- **Экран:** уже `formatMoney`/`formatNumStr` — не трогаем.
- **Скидка:** везде доля + `numFmt '0.0%'` (XLSX) / `formatPercent(доля)` (текст). Убрать вариант «×100 +
  numFmt '0.0'» в `downloadPriceListXLSX` (`documents.tsx:811,820`) → класть долю `row.scoringDiscount`
  с `numFmt '0.0%'`. В PDF `(x*100).toFixed(1)` → `formatPercent(x)` (даёт «X.X%»).

**Rationale:** Одно правило округления (до рубля) на представлении; ядро полной точности → golden
`dealCalculations` НЕ меняется от округления. `formatMoneyPlain` держит формат числа единым между PDF и
экраном.

**⚠️ Граница golden:** денежное округление в PDF/экране НЕ ловится golden `document-payload` (documents.tsx
замокан целиком; снапшот — только аргументы до границы). Значение аргументов не меняется. Но
`downloadPriceListXLSX` скидка `*100` → доля — это ВНУТРИ documents (после границы), тоже не в снапшоте.
Проверяется глазами + отдельным юнит-тестом форматтера (`formatMoneyPlain`).

**Alternatives considered:** округлять в ядре (round-then-sum) — ЯВНО вне объёма (сдвинет golden
`dealCalculations` широко; только по отдельному решению владельца).

---

## R6. `resolveLossBg` + именованные ARGB (REQ-4.4)

**Decision:** Ввести в `documents.tsx` (или `shared.tsx` при переиспользовании экраном) хелпер
`resolveLossBg(calc): string` возвращающий ARGB фона убыточной строки, + именованные константы
(`LOSS_BG_MANUAL='FFFECACA'`, `LOSS_BG_PROMO='FFF1F5F9'`, `LOSS_BG_SCORING='FFFEF3C7'`,
`LOSS_TEXT='FF991B1B'`). Логика: Опт — 3 ветки (manual > scoring; isPromoApplied; иначе scoring);
Подряд/Агент — 2 ветки (manual > scoring; иначе scoring). Оставить различие (у Подряда/Агента нет промо).

**Rationale:** `loss-highlight-logic-diverges` — косметика; вынос дедуплицирует цвета, различие Опт(3)/
остальные(2) корректно. Grep подтвердил: `resolveLossBg` не существует — создаём.

**Место:** используется только в XLSX-путях `documents.tsx` (экран красит через Tailwind, не ARGB) →
хелпер живёт в `documents.tsx`. Экран не трогаем (его подсветка — вне объёма части D по факту).

**Alternatives considered:** унифицировать до 3 веток везде — отвергнуто (Подряд/Агент не имеют промо,
ветка `isPromoApplied` мертва).

---

## R7. Типизация границы (REQ-4.5)

**Decision:** Ввести именованные типы (в `shared.tsx` или рядом с использованием):
- `PriceListRow` — по одной вариации на вкладку или общий с опц. полями. Т.к. поля различаются
  (Опт: `analyticalGroup, priceGroup, avgPrice, scoringDiscount, finalPrice, markupPrice?`; Подряд:
  `+defaultLoss, priceGroup`; Агент: `+rarusGroup, defaultLoss, finalSum`), заводим **три** типа:
  `WholesalePriceListRow`, `ContractPriceListRow`, `AgencyPriceListRow` (экспортируются из своих
  `*Tab.tsx`, как `*TableRowData`).
- `ScoringPivotRow`/`ScoringPivot` — форма `pivotTable` (`{ columns: {label}[], pivot: {...}[] }`).
- `InternalApprovalPayload` (три варианта: Опт/Подряд/Агент — разные наборы `client`/`metrics`) —
  `{ rows, client, metrics: TotalMetrics, dominantTerm, delivery }`.
- `download*` сигнатуры принимают эти типы вместо `any`. Снять `/* eslint no-explicit-any: off */` c
  `documents.tsx`; в flat-конфиге ужесточить до `error` для `documents.tsx`.

**Rationale:** `no-shared-calc-contract-any` — переименование поля формулы должно быть ошибкой
компиляции. Типы объявляются там же, где `*TableRowData` (в `*Tab.tsx`), documents импортирует.

**Тонкость:** типизация может вскрыть поле, которое документ реально читает, но которого нет в
`*CalcResult` → добавить в контракт (часть A), НЕ расширять `any` (REQ-4.5 / US5-AC2).

**Alternatives considered:** один union-тип `PriceListRow` с кучей опц. полей — отвергнуто (теряет
строгость; `undefined→NaN` вернётся). Три явных типа честнее.

---

## R8. Импорт через `buildRowKey` + лог (REQ-4.7)

**Decision:** В трёх `handleFileUpload` (Wholesale:770, Contract:677, Agency:694) заменить ручной
литерал `` `${metal} ${purity}_${group}` `` на `buildRowKey(`${metal} ${purity}`, group)` (формат
совпадает — поведение не меняется). В шаблоне (`documents.tsx` `download*ImportTemplateXLSX`) разбор
`row.metal.split(' ')` — оставить (это ОБРАТНАЯ операция ключа; buildRowKey тут неприменим — он собирает,
а шаблон разбирает). При `notFound` добавить `console.warn` с конкретным несопоставленным ключом.
Пустой `result` формулы → тихий `0` (решение №4) — `extractNumberFromCell` уже это делает, не трогать.

**Rationale:** `metal-split-roundtrip-fragile` — единый источник ключа + диагностика. `buildRowKey`
(Фаза 2) уже используется в `buildCalculatorRows`; матчер должен использовать тот же генератор, чтобы
формат не разъехался.

**Alternatives considered:** менять формат ключа — отвергнуто (сломает round-trip и id строк).

---

## R9. Дисциплина golden — что меняется и почему

**Decision (ожидаемые diff'ы снапшотов):**

| Снапшот | Изменение | Причина | Проверка |
|---|---|---|---|
| `wholesale/contract/agency.dealCalculations.snap` | **+ключи** `baseSum`,`basePriceDisplay`,`pricePerGram` (+Подряд: `virtualRevenue`,`virtualRowMargin`); значения существующих ключей БЕЗ сдвига | Часть A/R3, R4 (`summarizeGrouped` кладёт весь `calc`) | diff = только добавления |
| `document-payload.snap` — PriceList args | Опт/Агент: +аргумент `markupPrice` в хвосте вызова | Часть C/R2 | ожидаемо; сверить значение |
| `document-payload.snap` — InternalApproval payload | +ключи в `rows[].calc` (как в dealCalculations) | Часть A | diff = только добавления |
| `edge-cases.snap` | +ключи calc (если снапшотит `CalcResult`) — проверить, значения без сдвига | Часть A | diff = только добавления |
| `reverse-margin.snap` | **без изменений** (возвращает скидки, не `CalcResult`) | — | байт-в-байт |
| unit `shared.helpers` | +тест `formatMoneyPlain`; остальное без изменений | Часть D | новый тест зелёный |

**Rationale:** Все изменения снапшотов — либо ДОБАВЛЕНИЕ ключей (часть A/R3–R4), либо явный
`markupPrice`-аргумент (часть C). НИ ОДНО существующее значение не должно сдвинуться (округление — на
представлении, вне снапшота; virtual Подряда — идентичен на валидном НДС). Любой сдвиг значения = STOP.

**Процесс:** обновлять снапшоты по частям (`vitest -u` после каждой части A→F), каждый раз ревьюя diff;
снять/обновить frozen-комментарии Фазы 1 в `document-payload.test.tsx` (ссылки на баги
`pricelist-base-price-pdf-vs-screen-xlsx` и др.) → «сведено в Фазе 4, фича 010».

**Alternatives considered:** обновить все снапшоты одним махом в конце — отвергнуто (теряется
пофазный контроль diff'а).
