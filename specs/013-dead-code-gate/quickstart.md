# Quickstart: верификация closeout-013 (дед-код гейт)

## Автоматические проверки (после чистки, до включения гейта — «нулевая точка»)

```bash
npx tsc --noEmit --noUnusedLocals --noUnusedParameters   # 0 ошибок (было 20)
grep -rn TableSkeleton src/ tests/                        # только само определение исчезло — 0 строк
```

## Включение гейта + полный прогон

```bash
npm run typecheck:strict     # tsc --noEmit со включённым noUnusedLocals/noUnusedParameters — 0 ошибок
npm run lint                 # eslint --max-warnings=0, @typescript-eslint/no-unused-vars: error — 0
npm test                     # 232 теста (unit + golden) — все зелёные
git diff tests/golden/__snapshots__/   # ПУСТ — расчёт не изменился ни на байт
```

## Проверка, что гейт реально ловит (не просто включён формально)

```bash
# временно добавить в любой src/*.tsx файл строку:  const _unusedGateProbe = 1;  → переименовать
# без префикса _, напр. const unusedGateProbe = 1; — затем:
npm run typecheck:strict     # MUST упасть на TS6133 с указанием файла/строки
npm run lint                 # MUST упасть на @typescript-eslint/no-unused-vars
# убрать тестовую переменную, повторно прогнать — оба гейта снова зелёные
```

## Grep-проверки периметра (после правок — 0 строк, кроме легитимных)

```bash
grep -rn "ExportRow\|ScoringRow" src/WholesaleTab.tsx src/ContractTab.tsx src/AgencyTab.tsx  # пусто (импорты убраны)
grep -rn "parseUserInputPercent" src/WholesaleTab.tsx src/ContractTab.tsx src/AgencyTab.tsx   # пусто в табах (в shared.tsx остаётся)
grep -n "paymentScheduleTopContent" src/ContractTab.tsx src/AgencyTab.tsx                     # пусто
grep -n "FloatingFocusManager" src/shared.tsx                                                 # пусто
grep -n "TableSkeleton" src/shared.tsx                                                        # пусто
```

## Гейты перед сдачей

- [ ] `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` = 0 (уже включено штатно через tsconfig).
- [ ] `npm run typecheck:strict` / `lint` / `test` зелёные.
- [ ] `git diff tests/golden/__snapshots__/` пуст.
- [ ] Гейт ловит намеренно внесённую неиспользуемую переменную (проверено вручную и откачено).
- [ ] `TableSkeleton` удалён, grep не находит потребителей.
- [ ] `/speckit-analyze` — согласованность spec/plan/tasks.
- [ ] `/speckit-verify` (`formula-verifier`, Opus) — неизменность расчёта PASS.
- [ ] `/speckit-review` (`code-reviewer`, Opus) — PASS.
- [ ] `docs/testing-baseline.md` и `docs/refactoring-roadmap.md` обновлены (гейт включён, closeout закрыт).
