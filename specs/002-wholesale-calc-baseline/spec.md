# Feature Specification (BROWNFIELD BASELINE): Расчёт опта — действующие формулы

**Feature Branch**: `002-wholesale-calc-baseline`

**Created**: 2026-07-09

**Status**: Draft baseline (reverse-engineered)

> ⚠️ Это НЕ новая фича, а **обратная спецификация** уже работающего кода: фиксирует текущее
> поведение расчёта опта как REQ, чтобы у `formula-verifier` была база для сверки
> (принцип I конституции: REQ → код → проверка). Формулы процитированы из кода с привязкой
> `путь:строка`. **Требует подтверждения `formula-verifier` и владельцем продукта** прежде чем
> считаться нормативной. Формулы не переписывать — сверяться с кодом.

## Scope

- Вкладка «Калькулятор ДКП» (опт): `src/WholesaleTab.tsx` + хелперы/сторы `src/shared.tsx`.
- Вне охвата: Подряд (`ContractTab.tsx`), Агентский (`AgencyTab.tsx`), документы (`documents.tsx`) —
  отдельные brownfield-базлайны тем же методом.

## Requirements (действующее поведение)

### Расчёт по сделке — `dealCalculations`, `WholesaleTab.tsx:465–677`

- **REQ-W1 — Сумма сделки `sumDeal`** — `WholesaleTab.tsx:635`
  при `massPlan > 0`: `massPlan * avgPrice * (1 - activeDiscount) * (1 + markupPrice)`;
  иначе: `sumPlan * (1 - activeDiscount) * (1 + markupPrice)`.
- **REQ-W2 — Себестоимость `ccDeal`** — `WholesaleTab.tsx:642`: `avgCC * massDeal * (1 + markupCC)`.
- **REQ-W3 — Выручка `revenue`** — `WholesaleTab.tsx:643`: `nds > 0 ? sumDeal / nds : 0`
  (сумма сделки, приведённая к выручке делителем НДС `nds`).
- **REQ-W4 — Маржа сделки `margin`** — `WholesaleTab.tsx:644`: `revenue - ccDeal`.
- **REQ-W5 — Маржинальность сделки `profitability`** — `WholesaleTab.tsx:645`: `revenue > 0 ? margin / revenue : 0`.
- **REQ-W6 — Активная скидка `activeDiscount`** — `WholesaleTab.tsx:619–621`:
  ручная скидка `manualDiscount`, если задана, иначе скидка по скорингу `scoringDiscount`.
- **REQ-W7 — Виртуальные величины (для сравнения)** — `WholesaleTab.tsx:647–657`:
  `virtualSumDeal/virtualRevenue/virtualRowMargin/virtualProfitability` — те же формулы, но всегда
  со `scoringDiscount` (без ручной скидки).

### Итоги и сводный борд — `totalMetrics`, `WholesaleTab.tsx:691–728`; борд — `shared.tsx:874`

- **REQ-W8 — Агрегаты по активным сделкам** — `WholesaleTab.tsx:699–708`:
  `totalSum = Σ sumDeal`, `totalRevenue = Σ revenue`, `totalGrossMargin = Σ margin`,
  `totalMass = Σ massDeal` (только `isActive`).
- **REQ-W9 — Валовая маржинальность** — `WholesaleTab.tsx:711`: `totalRevenue>0 ? totalGrossMargin/totalRevenue : 0`.
- **REQ-W10 — Чистая маржа `netMargin`** — `WholesaleTab.tsx:713`: `totalGrossMargin - delivery` (delivery = `deliveryCost`).
- **REQ-W11 — Чистая маржинальность** — `WholesaleTab.tsx:714`: `totalRevenue>0 ? netMargin/totalRevenue : 0`.
- **REQ-W12 — Борд из 4 строк** — `shared.tsx:874+`: Товарооборот (`dealSum`), Валовая маржа
  (`grossMargin`), Чистая маржа (`netMargin`), Маржинальность.

### График платежей / транши — `paymentScheduleItems`, `WholesaleTab.tsx:759–794`

- **REQ-W13 — Агрегация траншей** — `WholesaleTab.tsx:768–777`: для каждой активной сделки по её
  условию оплаты, для траншей i=1..4: если доля `Транш i Доля` > 0, сумма транша
  `amount = sumDeal * share`, группируется по дням `Транш i Дни`.
- **REQ-W14 — Без траншей** — `WholesaleTab.tsx:783–784`: если траншей нет — вся `sumDeal` на день 0.
- **REQ-W15 — Метки дней** — `WholesaleTab.tsx:791`: `days == 0` → «На дату отгрузки», иначе «Через N дней».

## Assumptions / открытые вопросы (уточнить у владельца)

- Источники `avgPrice`, `avgCC` — `weightedAverages` (`WholesaleTab.tsx:414`), питаются из API/констант.
- `nds` — делитель НДС (значение и источник уточнить); при `nds == 0` выручка = 0 (край).
- `markupPrice`, `markupCC` — наценки (источник уточнить).
- Логика скоринга/скидок (`scoringDiscount`) — отдельная; в этом базлайне подробно не разложена.

## Проверка (для formula-verifier)

- Сверить каждый REQ-W* с указанной строкой кода (совпадает ли выражение).
- Прогнать `typecheck:strict`. Автотестов нет — проверять ручным пересчётом на конкретных входах.
- «Экран == документ» — отдельным базлайном по `documents.tsx`.
