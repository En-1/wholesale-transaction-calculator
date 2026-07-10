# Feature Specification (BROWNFIELD BASELINE): Расчёт подряда — действующие формулы

**Feature Branch**: `003-contract-calc-baseline`

**Created**: 2026-07-09

**Status**: Draft baseline (reverse-engineered)

> ⚠️ Обратная спецификация `src/ContractTab.tsx` (вкладка «Подряд / Toll Manufacturing»). Фиксирует
> действующие формулы как REQ для сверки `formula-verifier` (принцип I конституции). Привязка к строкам,
> выражения процитированы. Требует подтверждения verifier + владельцем. Не переписывать — сверять.

## Scope

- `src/ContractTab.tsx` (+ хелперы `src/shared.tsx`). Только золото (серебро/бриллианты исключены).

## Requirements (действующее поведение)

### Средневзвешенные — `weightedAverages` (`ContractTab.tsx:327`)
- **REQ-C1 — avgWorkPrice** `:354`: `Σ(workPrice*share)/Σshare` (Прайс Подряд).
- **REQ-C2 — avgCC** `:355`: `Σ(cc*share)/Σshare`; `cc` из `CC Подряд нов/old` по флагу `Новый расчет` (`:341,:328`).
- **REQ-C3 — avgLossLom / avgLossChistota** `:356-357`: средневзвеш. потери клиента по типу прайса.

### Расчёт по строке — `dealCalculations` (`ContractTab.tsx:365`)
- **REQ-C4 — massDeal** `:395`: `parseNum(input.massPlan)`; строка активна если `>0` (`:396`).
- **REQ-C5 — lossClient** `:406-408`: ручной `customLoss` или из справочника (Лом→avgLossLom, Чистота→avgLossChistota).
- **REQ-C6 — equivalentMetalMass** `:412`: `(massDeal/(1-safeLoss))*(rowPurity/basePurity)`; `safeLoss` = потери, обрезанные до 0.9999 (`:411`); `basePurity` 585(Лом)/999.9(Чистота) (`:389`).
- **REQ-C7 — workRevenue** `:477`: `nds>0 ? avgWorkPrice*massDeal*(1-activeDiscount)/nds : 0`; `nds = constData['НДС Россия'] || 1.2` (`:388`).
- **REQ-C8 — metalRevenue** `:478`: `massDeal*lossClient*baseMetal` (компенсация потерь металлом); `baseMetal = baseMetal585*(rowPurity/585)` (`:419`).
- **REQ-C9 — revenue** `:479`: `workRevenue + metalRevenue`.
- **REQ-C10 — cost** `:481`: `avgCC*massDeal`.
- **REQ-C11 — margin** `:483`: `revenue - cost`.
- **REQ-C12 — profitability** `:485-487`: по умолчанию с металлом — `margin/revenueWithMetal`, где `revenueWithMetal = revenue + massDeal*baseMetal`; переключатель `marginWithMetal`.
- **REQ-C13 — sumDeal** `:497`: `avgWorkPrice*massDeal*(1-activeDiscount)` («сумма за работу», Товарооборот строки).
- **REQ-C14 — activeDiscount** `:466`: ручная `manualDiscount` или средневзвеш. `scoringDiscount` (`:461-465`); скоринг по совокупной массе `totalEvalMass` (`:445`).

### Итоги / борд — `totalMetrics` (`ContractTab.tsx:523`)
- **REQ-C15 — агрегаты** `:536-538`: Товарооборот `dealSum=Σ sumDeal`, выручка `Σ revenue`, валовая маржа `Σ margin`.
- **REQ-C16 — netMargin** `:555`: `totalGrossMargin - delivery` (`deliveryCost`).
- **REQ-C17 — маржинальность с металлом**: знаменатель `totalRevenueWithMetal` (`:541,:554,:556`); `netProfitabilityWithMetal = netProfitability` (`:557`).
- **REQ-C18 — avgLoss** `:562`: `totalLossMass/totalMass`.

### График — `paymentScheduleItems` (`:590`) / `contractMetalItems` (`:601`)
- **REQ-C19 — единый денежный транш** `:595`: вся `dealSum` — «На дату отгрузки».
- **REQ-C20 — металл-транш** `:606`: `equivalentMetalMass` — «На дату заказа» (в граммах).

## Отличия от опта
1. Расчёт от массы (граммы), не от суммы позиций. 2. `revenue` = работа + компенсация металла.
3. `equivalentMetalMass` (пересчёт с потерями на базовую пробу). 4. График вырожден в один денежный + один металл-транш.
5. Маржинальность по умолчанию считается с металлом. 6. `lossClient` — отдельный параметр (в опте нет).
7. Скоринг по совокупной массе. 8. Только золото.

## Проверка (formula-verifier)
Сверить REQ-C* со строками; ручной пересчёт; `typecheck:strict`; «документ == экран» (см. 005, риски R3/R4).
