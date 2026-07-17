# Data Model: «Документ == экран» + шапка условий прайса (Фаза 4)

Формы данных, меняемые фичей 010. Единицы: деньги — рубли (полная точность в ядре, округление на
представлении); проценты/скидки/потери — **доли** (`0.25` = 25%).

---

## 1. Расширение `*CalcResult` (calc.ts, часть A)

Новые поля вычисляются в `compute*Deal` с полной точностью (НЕ округлять). Все существующие поля и их
значения — БЕЗ изменений.

### `CalcResult` (Опт) — добавить

| Поле | Тип | Формула (в `computeWholesaleDeal`) | Замещает в документе |
|---|---|---|---|
| `baseSum` | `number` | `massPlan>0 ? massDeal*avgs.avgPrice*(1+markupPrice) : sumPlan*(1+markupPrice)` | `baseSumTotal = sumDeal/(1-finalDiscount)` (`documents.tsx:114,649`) |
| `basePriceDisplay` | `number` | `avgs.avgPrice` (сырой, БЕЗ наценки) | база прайса (сырой avgPrice, см. §3) |
| `pricePerGram` | `number` | `massDeal>0 ? sumDeal/massDeal : 0` | `c.sumDeal/c.massDeal` (`documents.tsx:895`) |

*Неактивная строка (`!isActive`): `baseSum=0`, `pricePerGram=0`, `basePriceDisplay=avgs.avgPrice`.*

### `ContractCalcResult` (Подряд) — добавить

| Поле | Тип | Формула (в `computeContractDeal`) | Замещает |
|---|---|---|---|
| `baseSum` | `number` | `avgs.avgWorkPrice*massDeal` | `baseWorkSum` (`documents.tsx:314,1040`) |
| `basePriceDisplay` | `number` | `avgs.avgWorkPrice` | — |
| `pricePerGram` | `number` | `massDeal>0 ? sumDeal/massDeal : 0` | `c.sumDeal/c.massDeal` (`documents.tsx:1259`) |
| `virtualRevenue` | `number` | уже считается локально (`calc.ts:772`) | сводка `ContractTab.tsx:348` |
| `virtualRowMargin` | `number` | `virtualMargin` (`calc.ts:773`) | сводка `ContractTab.tsx:349` |

### `AgencyCalcResult` (Агент) — добавить

| Поле | Тип | Формула (в `computeAgencyDeal`) | Замещает |
|---|---|---|---|
| `baseSum` | `number` | `avgs.avgWorkPrice*massDeal` | `baseWorkSum` (`documents.tsx:485,1402`) |
| `basePriceDisplay` | `number` | `avgs.avgWorkPrice` | — |
| `pricePerGram` | `number` | `massDeal>0 ? workSum/massDeal : 0` (работа за грамм) | `c.workSum/c.massDeal` (`documents.tsx:1586`) |

*Агент уже имеет `virtualRevenue`/`virtualRowMargin` — не дублировать.*

**Правило представления (остаётся в документе, НЕ в ядре):** «цена за грамм» скрывается для бриллиантов
Опта — `row.groupName==='Бриллианты' ? null : calc.pricePerGram`.

---

## 2. Типы границы «вкладка↔документ» (часть E)

### `*PriceListRow` (экспортируются из `*Tab.tsx`)

```text
WholesalePriceListRow {
  analyticalGroup: string; priceGroup: string;
  avgPrice: number;            // база прайса — сырой avgPrice (== экран == XLSX == PDF)
  scoringDiscount: number;     // доля
  finalPrice: number;          // avgPrice*(1-scoringDiscount)*(1+markupPrice)
}
ContractPriceListRow {
  analyticalGroup: string; priceGroup: string;
  defaultLoss: number;         // доля
  avgPrice: number; scoringDiscount: number; finalPrice: number;  // finalPrice БЕЗ наценки
}
AgencyPriceListRow {
  analyticalGroup: string; rarusGroup: string;
  defaultLoss: number; avgPrice: number; scoringDiscount: number;
  finalPrice: number;          // цена работы, БЕЗ наценки
  finalSum: number;            // (metalPrice/(1-loss)+finalPrice)*(1+termMarkup) — С наценкой
}
```

### `ScoringPivot`

```text
ScoringPivotColumn { label: string }
ScoringPivotRow { group: string; termName?: string; markup?: number; [label: string]: number | string | null }
ScoringPivot { columns: ScoringPivotColumn[]; pivot: ScoringPivotRow[] }
```

### `InternalApprovalPayload` (три варианта — разные `client`/наборы столбцов)

```text
WholesaleInternalApprovalPayload {
  rows: TableRowData[];
  client: { name: string; inn: string; shipment: number|string; shipmentDiamonds?: number|string };
  metrics: TotalMetrics; dominantTerm: DominantTermData; delivery: number|string;
}
Contract…Payload { rows: ContractTableRowData[]; client:{name,inn,shipment}; metrics; dominantTerm; delivery }
Agency…Payload   { rows: AgencyTableRowData[];  client:{name,inn,shipment}; metrics; dominantTerm; delivery }
```

### Обновлённые сигнатуры `download*` (замена `any`)

| Функция | Было | Стало |
|---|---|---|
| `downloadPriceListPDF` | `(data:any[], paymentTerm, evalSum)` | `(data: WholesalePriceListRow[], paymentTerm: string, evalSum: number, markupPrice: number)` |
| `downloadPriceListXLSX` | `(data:any[], paymentTerm, evalSum)` | `(…, markupPrice: number)` |
| `downloadScoringPDF/XLSX` | `(pivotTable:any, …)` | `(pivotTable: ScoringPivot, …)` |
| `downloadInternalApprovalXLSX` | `({…}:any)` | `(payload: WholesaleInternalApprovalPayload)` |
| `downloadContractPriceListPDF/XLSX` | `(data:any[], evalSum, …)` | `(data: ContractPriceListRow[], evalSum:number, clientName:string, clientInn:string)` |
| `downloadAgencyPriceListPDF/XLSX` | `(data:any[], paymentTerm, evalSum, …)` | `(data: AgencyPriceListRow[], paymentTerm:string, evalSum:number, clientName:string, clientInn:string, markupPrice:number)` |
| `downloadContract/AgencyInternalApprovalXLSX` | `({…}:any)` | соответствующий `*InternalApprovalPayload` |
| `download*SpecificationPDF/XLSX` | `Map<string, *TableRowData[]>` уже типизированы | без изменений |

---

## 3. Шапка условий прайса (часть C)

**Опт / Агент:** строка шапки `«Условия: <paymentTerm>, наценка <formatPercent(markupPrice)>»` в PDF
(`PriceListPDF`/`AgencyPriceListPDF` infoRow), XLSX (доп. строка перед таблицей), экране (модалка прайса).
Источник: `markupPrice` (доля) активного условия — новый аргумент `download*PriceList*`.

**Подряд:** без строки наценки (наценки/условия нет). Существующая шапка сохраняется.

**Базовая цена прайса (все три):** столбец «база» = сырой `avgPrice` (`basePriceDisplay`-семантика).
Опт-PDF `documents.tsx:254` перестаёт домножать на `(1+markupPrice)`.

---

## 4. Форматтеры (shared.tsx, часть D)

| Имя | Статус | Правило |
|---|---|---|
| `formatMoney(val)` | есть | `₽`, округление до рубля |
| `formatMoneyPlain(val)` | **новый** | число с разделителями, округление до рубля, без символа (для табличных ячеек PDF) |
| `formatNumStr(val)` | есть | до 2 знаков (масса) |
| `formatPercent(val)` | есть | `(доля*100).toFixed(1)+'%'` |

Скидка: везде доля + `numFmt '0.0%'` (XLSX) / `formatPercent` (PDF-текст). Вариант «×100 + numFmt '0.0'»
удаляется.

`resolveLossBg(calc): string` (documents.tsx) + константы `LOSS_BG_MANUAL/PROMO/SCORING`, `LOSS_TEXT`.

---

## 5. Инварианты (проверяются formula-verifier)

- **INV-1:** база прайса PDF == XLSX == экран == сырой `avgPrice` (0 расхождений, все вкладки).
- **INV-2:** `documents.tsx` не содержит `sumDeal / (1 -` и `avgPrice * (1 +` (grep = 0).
- **INV-3:** значения существующих golden-величин не сдвигаются; меняются только добавленные ключи и
  `markupPrice`-аргумент.
- **INV-4:** скидка/потери — доли во всём выводе; масса — `formatNumStr`; деньги — округление до рубля.
- **INV-5:** сводка Подряда использует `res.virtualRevenue`/`res.virtualRowMargin`; формула
  virtual-выручки не дублируется в `ContractTab.tsx`.
