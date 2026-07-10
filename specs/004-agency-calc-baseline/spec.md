# Feature Specification (BROWNFIELD BASELINE): Расчёт агентского — действующие формулы

**Feature Branch**: `004-agency-calc-baseline`

**Created**: 2026-07-09

**Status**: Draft baseline (reverse-engineered)

> ⚠️ Обратная спецификация `src/AgencyTab.tsx` (вкладка «Агентский договор»). Фиксирует действующие
> формулы как REQ для сверки `formula-verifier`. Привязка к строкам, выражения процитированы.
> Требует подтверждения verifier + владельцем. Не переписывать — сверять.

## Scope

- `src/AgencyTab.tsx` (+ `src/shared.tsx`). Только золото; условия только `Договор === 'Агентский'`.
- Расчёт **двухпроходный (Pass 1 / Pass 2), взвешенный по `Доля ДКП`** (нормировка на Σдоля).

## Requirements (действующее поведение)

### Средневзвешенные — `weightedAverages` (`AgencyTab.tsx:395`)
- **REQ-A1** `:421-424`: `avgWorkPrice/avgCC/avgLossCC/avgLossClient = Σ(x*share)/Σshare`; источники CC/потерь по флагу `Новый расчет` и `priceType` (`:409-411`).

### Цена металла
- **REQ-A2 — metalPrice** `:489/:595`: `(parsedGoldPrice/basePurity)*rowPurity`; `basePurity` 585(Лом)/999.9(Чистота) (`:460`). Стартовая цена золота (`:268-269`): Лом → `gold585*nds`; Чистота → `(gold585*nds/585)*999.9`.

### Pass 1 — база и эквивалентная масса
- **REQ-A3 — baseSum** `:495`: `(metalPrice/(1-safeLoss)+workPrice)*massDeal*(1+termMarkup)`; взвешенно, нормируется на `pass1Share` (`:503-505`).
- **REQ-A4 — equivalentMetalMass** `:498`: `(massDeal*share)/(1-safeLoss)*(rowPurity/basePurity)`.
- **REQ-A5 — totalScoringBasket** `:509`: `Σ rowBaseSum` → корзина для тира скоринга (`:549`).

### Pass 2 — итоги строки
- **REQ-A6 — finalWorkPrice** `:601`: `workPrice*(1-activeDiscount)`; `activeDiscount` — ручная или средневзвеш. `scoringDiscount` (`:565-570`).
- **REQ-A7 — sum (sumDeal)** `:602`: `(metalPrice/(1-safeLoss)+finalWorkPrice)*massDeal*(1+termMarkup)`; взвеш., /`pass2Share`.
- **REQ-A8 — revenue** `:607`: `nds>0 ? sum/nds : 0`.
- **REQ-A9 — cost** `:613`: `(cc + deltaMe*(1+lossCC))*massDeal`; `deltaMe = (metalPrice/nds) - constGold585` (`:610`).
- **REQ-A10 — margin/profitability** `:634-635`: `margin = rowRevenue - rowCost`; `profitability = margin/rowRevenue`.

### Итоги / борд — `totalMetrics` (`AgencyTab.tsx:670`)
- **REQ-A11 — агрегаты** `:682-691`: `dealSum`, `Σ revenue`, `Σ margin`, `eqMass`.
- **REQ-A12 — netMargin** `:698`: `totalGrossMargin - delivery`; `netProfitability` `:699`: `netMargin/totalRevenue`.
- **REQ-A13 — avgLoss** `:704`: `totalLossMass/totalMass`.

### Транши
- **REQ-A14 — денежный транш «Sum Without Metal»** `:735-737`: `Σ(sumDeal - (metalPrice/(1-safeLoss))*massDeal)` → «На дату отгрузки».
- **REQ-A15 — металл-транши по массе** `:759-768`: `amount = equivalentMetalMass * Транш_i_Доля`, группировка по `Транш_i_Дни`; без траншей → день 0 (`:774-776`); формат «N г» (`:779-783`).

## Отличия от опта
1. Двухпроходность + взвешивание по `Доля ДКП`. 2. Наценка условий множителем `(1+termMarkup)`.
3. Металл-транши от `equivalentMetalMass`. 4. Денежный транш = сумма без металла (явное вычитание `metalCostPart`).
5. Только золото. 6. Параллельный виртуальный (скоринговый) контур маржи.

## Известные замечания в коде
- Мёртвая ветка-опечатка `'Лoom'` (`:875`, латинские o) — не влияет (работает `'Лом'`). Кандидат на чистку отдельным task-spec.

## Проверка (formula-verifier)
Сверить REQ-A* со строками; ручной пересчёт (особенно двухпроходное взвешивание); `typecheck:strict`;
«документ == экран» (005: R4 — «работа за грамм» = `workSum/massDeal`).
