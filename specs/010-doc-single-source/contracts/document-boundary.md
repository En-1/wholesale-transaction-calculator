# Contract: граница «вкладка↔документ» (фича 010, часть E)

Единственный внешний контракт фичи — типизированная граница между `*Tab.tsx` (вычисляют) и
`documents.tsx` (форматируют). После Фазы 4 переименование/удаление поля результата расчёта ДОЛЖНО быть
ошибкой компиляции, а не тихим `undefined→NaN` в клиентском документе.

## Принцип

- `documents.tsx` — **presentation-only**: принимает готовые величины, только форматирует. Никакой
  расчётной арифметики (`sumDeal/(1-…)`, `avgPrice*(1+…)`, реконструкция базовой суммы/цены/за-грамм).
- Все расчётные поля приходят в `*CalcResult` (через `*TableRowData.calc`) или в типизированных
  `*PriceListRow`/`ScoringPivot`/`*InternalApprovalPayload`.
- `@typescript-eslint/no-explicit-any: error` на `documents.tsx` (file-level `off` снят).

## Публичные сигнатуры (после фичи)

```ts
// Прайс-лист (Опт) — +markupPrice для шапки условий
downloadPriceListPDF(data: WholesalePriceListRow[], paymentTerm: string, evalSum: number, markupPrice: number): Promise<void>
downloadPriceListXLSX(data: WholesalePriceListRow[], paymentTerm: string, evalSum: number, markupPrice: number): Promise<void>

// Прайс-лист (Агент) — +markupPrice
downloadAgencyPriceListPDF(data: AgencyPriceListRow[], paymentTerm: string, evalSum: number, clientName: string, clientInn: string, markupPrice: number): Promise<void>
downloadAgencyPriceListXLSX(data: AgencyPriceListRow[], paymentTerm: string, evalSum: number, clientName: string, clientInn: string, markupPrice: number): Promise<void>

// Прайс-лист (Подряд) — без наценки, сигнатура по данным не меняется, только тип data
downloadContractPriceListPDF(data: ContractPriceListRow[], evalSum: number, clientName: string, clientInn: string): Promise<void>
downloadContractPriceListXLSX(data: ContractPriceListRow[], evalSum: number, clientName: string, clientInn: string): Promise<void>

// Скоринг
downloadScoringPDF(pivotTable: ScoringPivot, isPromoMode?: boolean, promoPricesTable?: PromoPriceRow[]): Promise<void>
downloadScoringXLSX(pivotTable: ScoringPivot, isPromoMode?: boolean, promoPricesTable?: PromoPriceRow[]): Promise<void>
downloadContractScoringPDF(pivotTable: ScoringPivot): Promise<void>
downloadContractScoringXLSX(pivotTable: ScoringPivot): Promise<void>

// Внутреннее согласование
downloadInternalApprovalXLSX(payload: WholesaleInternalApprovalPayload): Promise<void>
downloadContractInternalApprovalXLSX(payload: ContractInternalApprovalPayload): Promise<void>
downloadAgencyInternalApprovalXLSX(payload: AgencyInternalApprovalPayload): Promise<void>

// Спецификация — уже типизированы Map<string, *TableRowData[]>, без изменений
// Шаблоны импорта — уже *TableRowData[], без изменений
```

## Обратная совместимость

Меняются только **типы** параметров (сужение с `any`) и добавляется хвостовой параметр `markupPrice`
(Опт/Агент прайс). Все call-site в `*Tab.tsx` обновляются в том же коммите (часть C/E). Golden
`document-payload` фиксирует новый аргумент осознанно.

## Проверка контракта

- `typecheck:strict` зелёный при точных типах (не `any`).
- `lint` с `no-explicit-any:error` на `documents.tsx` — 0 нарушений.
- Негативный тест мышления: удалить поле из `CalcResult` → `tsc` падает на `documents.tsx` (US5-AC2).
