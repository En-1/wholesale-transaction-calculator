# Quickstart: проверка фичи 008-calc-core (Фаза 2)

Как убедиться, что вынос ядра `src/calc.ts` сохранил поведение бит-в-бит. Прогонять **после
каждого** из 6 шагов извлечения (не только в конце).

## Гейты (все обязаны быть зелёными)

```bash
# 1. Golden-master — контракт поведения. Снапшоты Фазы 1 НЕ должны меняться.
npm run test:golden
git diff --stat tests/golden/__snapshots__/     # должен быть ПУСТ

# 2. Полный набор тестов (unit + golden), включая новые тесты calc.ts
npm test

# 3. Строгая типизация и линт
npm run typecheck:strict
npm run lint
```

## Проверка чистоты `calc.ts` (REQ-2.1)

```bash
# Не должно быть ни одного совпадения (кроме, возможно, `import type` из ./shared):
grep -nE "from 'react'|from \"react\"|zustand|document\.|window\.|useApiStore|getState\(" src/calc.ts
```
Ожидание: нет импортов React/zustand и обращений к DOM. Импорт **типов** из `./shared`
(`import type {...}`) и чистых парсеров — допустим (см. data-model, инвариант чистоты).

## Проверка устранения дублей (REQ-2.2)

```bash
# scoringMap build больше не встречается в теле вкладок (только вызов buildScoringMap):
grep -nE "s\['Договор'\]|new Map<string, ScoringRow\[\]>" src/*Tab.tsx
# safeLoss/clampLoss inline-выражение больше не дублируется:
grep -nE ">= 1 \? 0\.9999" src/*.tsx src/*.ts
# calculatorRows не собирается вручную в каждой вкладке (вызов buildCalculatorRows):
grep -n "buildCalculatorRows" src/*Tab.tsx
```
Ожидание: инлайновые копии исчезли; на их месте — вызовы функций `calc.ts`.

## Проверка делегирования (REQ-2.3)

- Тело `dealCalculations` useMemo каждой вкладки = `return computeXxxDeal({...})` с тем же массивом deps.
- `applyMassAction` трёх сторов и сеттеры золота зовут `calc.*`; `set()`/история — в сторе.

## Ручной smoke (не заменяет golden)

- `npm run dev`, открыть каждую вкладку, ввести сценарий S1–S4 из `docs/test-scenarios.md` —
  числа на экране и в PDF/XLSX не изменились.

## Что делать при КРАСНОМ golden

**STOP.** Не запускать `vitest -u`, не обновлять снапшот. Разобрать причину:
1. **Ошибка выноса** (перепутал поле/порядок) → исправить код, вернуть зелёный.
2. **Реально разошедшаяся копия** (унифицировал намеренно-разное) → вернуть исходную форму на этом
   call-site, TODO на Фазу 3, golden снова зелёный.
См. research Decision 3 (Агент НДС, pickTier, evalSum) — типичные ловушки.

## DoD (сводно)

- [ ] `src/calc.ts` существует и чист (grep).
- [ ] Дубли заменены вызовами ядра (grep).
- [ ] `useMemo`/редьюсеры делегируют.
- [ ] `npm run test:golden` зелёный, `git diff` по снапшотам пуст.
- [ ] Новые юнит-тесты `tests/unit/calc.*.test.ts` (примитивы + `computeXxxDeal`) зелёные.
- [ ] `typecheck:strict`, `lint`, `npm test` — exit 0.
- [ ] 6 коммитов (по шагам), у каждого зелёный golden.
