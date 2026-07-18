# Quickstart: Фаза 5 — состояние, поток данных, устойчивость (011-state-resilience)

## Предпосылки

- Фаза 4 закрыта (calc.ts единый источник; документы == экран). Фаза 5 **не трогает расчёт**.
- Baseline зелёный: `npm run test:golden` (21), `npm test`, `npm run typecheck:strict`, `npm run lint`.
- `git diff tests/golden/__snapshots__/` — ПУСТ (инвариант всей фазы, SC-001).

## Порядок реализации (модель/эффорт)

**Opus/high — A→B→C→D** (аккуратность каркаса/миграции/сброса), под-коммит на часть:

- **A** — единый `fetchAllSheets` в `shared.tsx`; `App.tsx` импортирует; убрать init `globalPaymentTerm`;
  ленивый терм во вкладке (уже есть `globalPaymentTerm || terms[0]`). Foundation для D/E.
- **B** — фабрика `createDealStore<TRowInput>`; 3 стора — тонкие обёртки; поведение undo/redo/history/
  mass-action ДОСЛОВНО (golden `reverse-margin` неизменен).
- **C** — `partialize` (без `past/future`) + `migrate` (частичный, сохранить активную сделку) у 3
  deal-сторов и `appStore`; `pruneOrphans` once-on-load.
- **D** — `useDealActions.handleResetAll`: рефетч `fetchAllSheets` ВЕЗДЕ (решение №3); профиль затирается.

**⏸️ ПЕРЕКЛЮЧЕНИЕ: `/model → Sonnet/medium`** (E–F механические):

- **E** — SWR: `window`-focus revalidate в `useEffect` (lint-чистый, не `document.addEventListener`);
  retry+backoff; `AbortController`; пер-лист диагностика (`{sheet,status}`) вместо `every(res.ok)`.
- **F** — tech-auth: `isTechAuth` вне `partialize` (session-only); форма пароля вместо `window.prompt/alert`;
  снять `eslint-disable no-restricted-globals`.

## Гейты после реализации (на Opus, пин)

1. `npm run typecheck:strict` — зелёный.
2. `npm run lint` — зелёный, БЕЗ нового `eslint-disable`; disable на `alert`/`prompt` СНЯТ.
3. `npm test` — зелёный; новые store/integration-тесты проходят.
4. **`git diff tests/golden/__snapshots__/` — ПУСТ** (расчёт не тронут). Если поехал — STOP.
5. `/speckit-analyze` (согласованность spec↔plan↔tasks).
6. `/speckit-verify` (formula-verifier — подтвердить неизменность расчёта).
7. `/speckit-review` (code-reviewer — стек/DOM/листенеры/секреты).

## Новые тесты (проверка Фазы 5 — НЕ golden)

| Тест | Что проверяет | REQ |
|---|---|---|
| `deal-store-factory.test.ts` | undo/redo/pushHistory/applyGlobalMass идентичны на 3 сторах | REQ-5.1 |
| `persist-migrate.test.ts` | гидрация старой version/orphan-ключей: past/future пусты, сделка жива, orphans убраны | REQ-5.2 |
| `fetch-single-source.test.ts` | одна реализация; фетчер не пишет globalPaymentTerm; терм-дефолт=terms[0] | REQ-5.3 |
| `reset-refetch.test.tsx` | reset → fetchAllSheets вызван на Опт/Подряд/Агент; профиль/сделка очищены | REQ-5.4 |
| `swr-resilience.test.ts` | retry (fail→ok); abort (unmount→нет setState); ошибка содержит {sheet,status} | REQ-5.5 |
| `tech-auth-session.test.ts` | isTechAuth не в persist (после reload false); grep prompt/alert=0 | REQ-5.6 |

## Ключевые инварианты (не нарушать)

- **Расчёт заморожен** — `calc.ts` не редактируется; golden байт-в-байт.
- **Split-zustand** — фабрика даёт 3 отдельных persisted-стора (не 1).
- **Никаких новых нативных диалогов/`document`-слушателей** — `GlobalConfirm`/форма; `window`-focus в `useEffect`.
- **Решение №3** — reset рефетчит везде; затирание профиля намеренно (не «чинить»).
- **Поведение undo/redo/mass дословно** — иначе golden `reverse-margin` поедет.
