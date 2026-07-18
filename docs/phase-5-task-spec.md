# Task-spec: Фаза 5 — состояние, поток данных, устойчивость

_По шаблону [templates/task-spec.md](../templates/task-spec.md). Фаза 5 из
[refactoring-roadmap.md](refactoring-roadmap.md). Предусловие — Фаза 2 (calc.ts; формулы вынесены).
Смешанная: **[Δ]** persist-migrate / resetAll / tech-auth · **[=]** фабрика стора / fetcher / SWR._

## Модель и эффорт (экономия токенов)

- **База: Opus, эффорт high** — части B (фабрика стора, дженерики), C (persist-migrate, гидрация
  несовместимого стейта) и D (resetAll — поведение) требуют аккуратности.
- **⏸️ ПЕРЕКЛЮЧЕНИЕ (1×↓, после B–D):** части A/E/F (единый fetcher, SWR-устойчивость, tech-auth форма) —
  механические; попроси человека `/model → Sonnet/medium`, доделай на Sonnet.
- Гейты `formula-verifier`/`code-reviewer` — на Opus (пин). Расчёт НЕ трогаем → `formula-verifier` здесь
  подтверждает лишь неизменность (golden байт-в-байт).

## Что нужно сделать

Убрать техдолг слоя состояния/сети/доступа: дублирование каркаса сторов и загрузчика, отсутствие
`migrate`, усечённый SWR, персистящийся тех-доступ. **Расчёт (`calc.ts`) не трогаем** — golden обязан
остаться байт-в-байт; проверка Фазы 5 — новые store/integration-тесты.

## Зачем это нужно

Persist без `migrate` гидрирует несовместимый стейт после релиза (риск неверного расчёта/падения undo);
дубль `fetchAllSheets` уже разошёлся по семантике ошибок; тройной каркас deal-стора множит правки и
рассинхрон; тех-доступ с редактором сырых данных переживает перезагрузку; SWR не ревалидирует и глухо
падает. Всё это — надёжность и поддерживаемость без изменения чисел.

## Что входит (порядок: сперва Opus B–D, затем ⏸️→Sonnet A/E/F)

**B. Фабрика `createDealStore<TRowInput>({ rowInputsKey, applyMassAction })` в `shared.tsx`** [=].
Инкапсулировать общий каркас: `past/future` + `pushHistory/undo/redo` + `applyGlobalMass` +
`setRowInput(s)` + сброс. Три стора (`useWholesaleStore`/`useContractStore`/`useAgencyStore`) — тонкие
обёртки; специфична только формула `applyMassAction` (она уже делегирует в `calc.ts`). **Поведение
сохранить дословно** — undo/redo/history/mass-action идентичны (`deal-store-boilerplate-x3`).

**C. `persist` `migrate` + `partialize`** [Δ на рассогласовании версий]. Для трёх deal-сторов и
`useAppStore` задать `migrate`: при несовпадении версии — чистить `past/future` (самое хрупкое) и
детерминированно приводить/сбрасывать несовместимое; активную сделку сохранять, если совместима.
`partialize`: **не персистить `past/future`**; при гидрации/расчёте отбрасывать осиротевшие `rowInputs`
(ключей нет в текущем `calculatorRows`) (`persist-no-migrate-deal-stores`, `stale-rowinputs-on-grouping-change`).

**D. Унифицировать `handleResetAll`** [Δ, решение №3]. Рефетчить справочники (`fetchAllSheets()`) при сбросе
**во всех трёх вкладках** (Опт сейчас не рефетчит — добавить). Общую логику вынести в хук `useDealActions`
(mass-action/reset), JSX-совместимо (`useCallback`, zustand `getState`, общий `confirmDialog`) — без
нативных диалогов. Затирание общего профиля при сбросе — **оставить** (решение №3, намеренно)
(`massaction-handlers-cloned-resetall-diverges`).

**A. Единый `fetchAllSheets` в `shared.tsx`** [=]. Удалить копию из `App.tsx`; `App` импортирует общий.
Семантика ошибок единая (функция всегда `throw`; вызыватель на mount оборачивает с локальным catch, если
нужно проглатывание). Убрать инициализацию `globalPaymentTerm` из фетчера — дефолт-терм вычислять лениво в
вкладках (`useMemo`, fallback `terms[0]`) (`dup-fetchallsheets-divergent`, `fetch-knows-wholesale-store`).

**E. SWR-устойчивость** [=]. Ревалидация по фокусу/`visibilitychange` через `useEffect` (жизненный цикл, не
DOM-мутация); один retry с backoff; `AbortController` в cleanup `useEffect`; вместо глухого
`responses.every(res.ok)` — диагностика по листам (`{ sheet, status }`) в ошибке/тосте
(`swr-onmount-only-no-revalidate`).

**F. Тех-авторизация** [Δ]. Исключить `isTechAuth` из persist (**session-only** — доступ не переживает
перезагрузку); единый путь входа с одним источником пароля; заменить `window.prompt/alert` (`App.tsx`) на
форму/`GlobalConfirm` — снимает Phase-0 `eslint-disable no-restricted-globals` (`tech-auth-persisted-two-paths`).

## Как понять, что задача готова

- [ ] `shared.tsx`: три deal-стора — тонкие обёртки над `createDealStore`; дубль каркаса устранён (grep).
- [ ] `migrate`+`partialize` у трёх deal-сторов и `appStore`; `past/future` не персистятся; осиротевшие
      `rowInputs` отбрасываются. Тест: гидрация со старой версией/чужой группировкой не ломает расчёт.
- [ ] `fetchAllSheets` — один в `shared`; `App` импортирует; терм-дефолт ленивый во вкладках.
- [ ] `handleResetAll` рефетчит справочники во всех трёх; тест: reset → `fetchAllSheets` вызван (все вкладки).
- [ ] SWR: refetch по фокусу; retry с backoff; `AbortController`; ошибка различает листы. Тесты на retry/abort.
- [ ] `isTechAuth` не персистится; вход — единый, без `window.prompt/alert`; `eslint-disable` на них снят.
- [ ] **golden байт-в-байт не изменён** (`git diff` по `tests/golden/__snapshots__/` пуст) — расчёт не тронут.
- [ ] `typecheck:strict`/`lint`/`test` зелёные; новые store/integration-тесты зелёные.

## Что точно не входит

- Любые правки формул/чисел (расчёт заморожен; golden не должен измениться).
- Перф-мемоизация, дедуп UI-компонентов, `columnHelper`, `basePriceDisplay`-cleanup — Фаза 6.
- Реальная серверная защита тех-раздела (бэкенд) — вне фронта (эскалация).

## Ограничения

- **golden неизменен** — если снапшот расчёта поехал, значит задели ядро: STOP.
- Строгий стек: split-zustand сохраняется (фабрика возвращает три отдельных стора с `persist`); только
  JSX-события/`useEffect` (ревалидация по фокусу — жизненный цикл, допустимо; без `document.addEventListener`);
  нативные `prompt/alert` заменяются на `GlobalConfirm`/форму (приводит к соблюдению правила).
- Гейт `guard-src`: открыть фичу `/speckit-specify` (011) перед правкой `src/`.

## Требования и трассировка

- `REQ-5.1` — `createDealStore` (дедуп каркаса, поведение сохранено) → проверка: undo/redo/mass-action тесты; golden reverse-margin неизменен.
- `REQ-5.2` — `migrate`+`partialize` → проверка: тест гидрации несовместимого/устаревшего persist.
- `REQ-5.3` — единый `fetchAllSheets` + ленивый терм → проверка: одна копия (grep); терм-дефолт во вкладке.
- `REQ-5.4` — `handleResetAll` рефетчит везде (решение №3) → проверка: тест «reset → fetch» на трёх вкладках.
- `REQ-5.5` — SWR retry/focus/abort/диагностика листов → проверка: тесты retry и abort; ошибка содержит sheet.
- `REQ-5.6` — tech-auth session-only + единый вход без нативных диалогов → проверка: `isTechAuth` не в persist; `eslint-disable` снят; форма вместо prompt.

## Риск

**Средний.** Риск сосредоточен в B (фабрика — не изменить поведение undo/redo/mass-action) и C (migrate —
не стереть валидную активную сделку и не гидрировать мусор). Митигируется: golden reverse-margin (формула
mass-action) + новые store-тесты. A/E/F — низкий риск (механика). Расчёт не трогаем → продуктовый риск чисел
нулевой (golden байт-в-байт).

## Что нужно проверить перед сдачей

- `git diff tests/golden/__snapshots__/` пуст (расчёт не тронут); `typecheck:strict`/`lint`/`test` зелёные.
- Store/integration-тесты: миграция, undo/redo через фабрику, reset→refetch, SWR retry/abort, tech session-only.
- `formula-verifier` (Opus): подтвердить неизменность расчёта; `code-review` (Opus): PASS.
- Нет новых нативных слушателей/диалогов; split-zustand и persist сохранены.

## Допустимые отклонения

- Ревалидацию по фокусу реализовать в `useEffect` (жизненный цикл). Если строгая трактовка запрета
  нативных слушателей мешает `visibilitychange` — ограничиться авто-retry + существующей кнопкой refresh
  (без `window`-listener), зафиксировать выбор.
- Политику `migrate` (сбрасывать deal-стейт целиком vs частично) уточнить на `/speckit-plan`; при риске
  потери данных пользователя — предпочесть чистку только `past/future` + осиротевших ключей, активную сделку
  сохранять.
- **Эскалация (уточнить у владельца на /speckit-plan):** tech-доступ **session-only** (рекомендуется —
  редактор сырых данных не должен переживать перезагрузку) vs сохранять `isTechAuth`. По умолчанию — session-only.
