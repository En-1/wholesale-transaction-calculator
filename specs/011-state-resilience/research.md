# Research: Фаза 5 — состояние, поток данных, устойчивость (011-state-resilience)

Стек зафиксирован (Конституция §II): React 18 функциональный + TS strict + Zustand (split + `persist`) +
`sonner` + `vitest`. Новых зависимостей нет. Ниже — проектные решения по каждой части (A–F) с
обоснованием и отклонёнными альтернативами. **Расчёт `calc.ts` не трогаем — golden байт-в-байт (SC-001).**

---

## D0. Инвариант расчёта (сквозной)

- **Decision**: Никакой код Фазы 5 не меняет `calc.ts` и не меняет ЧИСЛА, которые видит расчёт.
  `applyMassAction` уже делегирует формулы в `calc.ts` (Фаза 2) — фабрика переносит тело дословно.
- **Rationale**: golden-master (`tests/golden`) заморозил числа; `git diff` по `__snapshots__/` обязан
  быть пуст. Проверка Фазы 5 — НОВЫЕ store/integration-тесты, не изменение существующих golden.
- **Проверка**: `npm run test:golden` до/после — идентичный вывод; `git diff tests/golden/__snapshots__/` пуст.

---

## D1. Фабрика `createDealStore<TRowInput>` (часть B, REQ-5.1)

- **Decision**: Дженерик-фабрика в `shared.tsx`, возвращающая **отдельный** `create(persist(...))`-стор.
  Параметры: `rowInputsKey` (`'rowInputs'` | `'contractRowInputs'` | `'agencyRowInputs'`), фабрика
  дефолтного `TRowInput` (`makeDefaultInput(state)`), специфичная `applyMassAction`, начальный
  state-специфичный набор полей (фильтры/флаги вкладки), `persistName`, `persistVersion`, `migrate`,
  `partialize`. Общий каркас: `past`/`future`, `pushHistory`/`undo`/`redo`, `applyGlobalMass`,
  `setRowInput(s)`, `pruneOrphans`. Три стора — тонкие обёртки.
- **Ключевое ограничение (Конституция §II)**: **split-zustand сохраняется** — фабрика вызывается ТРИ раза
  и возвращает ТРИ независимых persisted-синглтона (не один объединённый стор). Имена persist разные
  (`wholesale-deal-cache`/`contract-deal-cache`/`agency-deal-cache`), версии сохраняются как есть
  (Опт `2`, Подряд/Агент `1`).
- **Дословность поведения**: undo/redo/history/`applyGlobalMass`/`applyGlobalLoss` — идентичны прежним
  (та же `slice(-50)`, тот же порядок `past/future/rowInputs`). `applyMassAction` разное только формулой,
  тело остаётся в обёртке (передаётся как параметр, читает `state[rowInputsKey]`).
- **Различия сторов, которые фабрика ДОЛЖНА учесть (не унифицировать «на глаз»)**:
  - `applyGlobalLoss` есть у Подряда/Агента, нет у Опта → опциональный экшен (фабрика добавляет, если
    задан ключ `customLoss`-семантики; проще — обёртки Подряда/Агента добавляют свой `applyGlobalLoss`
    поверх common через тот же helper, а Опт — нет).
  - `resetDeal`/`resetFilters` содержат вкладко-специфичные поля (`priceType`/`goldPrice`/`marginWithMetal`/
    `globalPaymentTerm`/`selectedMetals`/`massActionLoss` и т.д.) → фабрика принимает `dealDefaults` и
    `filterDefaults` от обёртки; общий блок (`rowInputs:{}`, `past:[]`, `future:[]`) — из каркаса.
  - `setPriceType` (Подряд/Агент) чистит `customLoss` во всех строках; Агент вдобавок пересчитывает
    `goldPrice` через `calculateGoldPrice` (чтение стора → `calc.ts`). Это остаётся в обёртке.
  - Дефолт `TRowInput` при `applyMassAction`/`applyGlobalMass`/`applyGlobalLoss` разный
    (`{paymentTerm, manualDiscount, massPlan, sumPlan}` у Опта; `{manualDiscount, massPlan, customLoss}` у
    Подряда; `{paymentTerm, manualDiscount, massPlan, customLoss}` у Агента) → параметр `makeDefaultInput`.
- **Alternatives rejected**:
  - *Единый параметризованный стор с полем `tab`* — нарушает split-zustand (Конституция §II) и объединяет
    persist; отклонено.
  - *Слить `applyMassAction` в один проход с флагами* — риск изменить формулу/поведение (mass-action под
    golden `reverse-margin`); отклонено (аналогично запрету слияния `compute*Deal` в Фазе 2).
- **Проверка**: новые `tests/unit` (или `tests/integration`) на undo/redo/pushHistory/applyGlobalMass для
  всех трёх сторов; golden `reverse-margin` не меняется.

---

## D2. `migrate` + `partialize` (часть C, REQ-5.2)

- **Decision (partialize)**: `partialize` каждого deal-стора **исключает `past`/`future`** из
  персистируемого объекта (история не переживает перезагрузку — чистый выигрыш, undo стартует пустым).
  Остальные поля (активная сделка `rowInputs`, фильтры/флаги) персистятся как раньше.
- **Decision (migrate)**: **частичная** политика (рекомендация владельца, task-spec): при несовпадении
  `version` — вернуть безопасный merge: сбросить `past`/`future` к `[]`, привести несовместимые поля к
  дефолтам, но **сохранить активную сделку `rowInputs`, если её форма совместима** (объект `Record<string,
  TRowInput>`). НЕ стирать сделку целиком. Для `useAppStore` — `migrate` тривиальный (сейчас `version:1`,
  структура плоская: `activeTab`/`clientName`/`clientInn`; `isTechAuth` уходит из persist — см. D6).
- **Decision (осиротевшие `rowInputs`)**: `row.id = buildRowKey(metal, group)` (`calc.ts:246,377`) —
  **зависит от группировки**. При смене группировки все прежние ключи становятся осиротевшими; при
  возврате группировки — «оживают» (`stale-rowinputs-on-grouping-change`). Т.к. `calc.ts` читает
  `currentInputs[row.id]` только по текущим id, осиротевшие ключи **не влияют на числа видимых строк**
  (безопасны для расчёта), но копятся в persist и оживают между сессиями.
  - **Механизм**: фабрика добавляет экшен `pruneOrphans(validRowIds: string[])`, который удаляет из
    `state[rowInputsKey]` ключи вне `validRowIds` (и возвращает **тот же** state, если удалять нечего —
    без лишних ре-рендеров). Экшен вызывается из вкладки **один раз после первой готовности данных**
    (`useEffect` с `ranOnce`-ref, guard `calculatorRows.length > 0`), НЕ на каждую смену группировки —
    так «накопление в persist» очищается на загрузке и не рвётся within-session переключение группировки.
  - **Rationale выбора «once-on-load», а не «на каждую смену группировки»**: на загрузке текущая
    группировка = персистированная, значит orphan-ключи — от группировки, которую пользователь ранее
    покинул (истинно устаревшие). Прунинг на КАЖДУЮ смену группировки удалял бы правки при простом
    просмотре другой группировки (потеря данных) — отклонено.
- **Ограничение**: `migrate` в zustand/persist получает ТОЛЬКО persisted-state (без API/`calculatorRows`),
  поэтому orphan-прунинг НЕ может жить в `migrate` — он живёт в слое потребления (`useEffect` вкладки),
  что соответствует формулировке task-spec «при гидрации/**расчёте** отбрасывать осиротевшие `rowInputs`».
- **Alternatives rejected**:
  - *Стирать весь deal-стейт при version-mismatch* — теряет валидную активную сделку (риск потери данных
    пользователя); отклонено в пользу частичной политики.
  - *Прунинг orphans в `partialize`/`migrate`* — невозможно (нет `calculatorRows`); отклонено.
- **Проверка**: тест гидрации — засев `localStorage` со старой `version` и/или orphan-ключами → после
  `persist.rehydrate()`/пересоздания стора `past/future` пусты, активная сделка жива, orphan-прунинг
  убирает лишние ключи; расчёт на фикстуре не ломается.

---

## D3. Единый `fetchAllSheets` (часть A, REQ-5.3)

- **Decision**: Оставить ОДНУ реализацию — в `shared.tsx` (она уже «всегда `throw`», версия для `toast.promise`).
  Удалить копию из `App.tsx`; `App.tsx` импортирует `fetchAllSheets` из `./shared`. Семантика единая:
  функция всегда `throw` при ошибке; вызыватель на mount (в `App`) оборачивает `catch` (проглатывание,
  работа на кэше). Убрать из `fetchAllSheets` инициализацию `globalPaymentTerm` (строки `setGlobalPaymentTerm`)
  — загрузчик перестаёт знать про `useWholesaleStore` (`fetch-knows-wholesale-store`).
- **Ленивый терм-дефолт**: вкладки УЖЕ вычисляют `activeGlobalTerm = globalPaymentTerm || terms[0]['Условия']`
  (`WholesaleTab:225`, `AgencyTab:254`) — значение при пустом `globalPaymentTerm` то же, что раньше давал
  фетчер. Значит удаление init из фетчера **не меняет наблюдаемый терм** (тот же `terms[0]`), только убирает
  побочную запись в стор при загрузке. Подряд `globalPaymentTerm` не имеет — не затронут.
- **Тонкость**: раньше фетчер ЗАПИСЫВАЛ `globalPaymentTerm := terms[0]` в стор Опта (персистилось). После
  правки `globalPaymentTerm` остаётся `''` до явного выбора пользователем, а дефолт берётся лениво. Это
  поведенчески эквивалентно на экране/в расчёте (то же значение), но не «прилипает» в persist —
  желаемое поведение (устранение связанности). Зафиксировано как намеренное.
- **Alternatives rejected**: держать копию в `App.tsx` — источник расхождения семантики ошибок; отклонено.
- **Проверка**: `grep -c 'export async function fetchAllSheets'` = 1 (в `shared.tsx`); `App.tsx`
  импортирует; тест «фетчер не пишет `globalPaymentTerm`» / терм-дефолт во вкладке = `terms[0]`.

---

## D4. Унификация `handleResetAll` + `useDealActions` (часть D, REQ-5.4, решение №3)

- **Decision**: Хук `useDealActions(store, table, extras)` в `shared.tsx` инкапсулирует общий `handleResetAll`
  (и, при выгоде, mass-action-обвязку): `confirmDialog` → `startTransition(() => { resetProfile();
  store.resetDeal(); table.getColumn('groupName')?.setFilterValue(''); ...extras.reset(); })` →
  **`toast.promise(fetchAllSheets(), {...})` ВО ВСЕХ ТРЁХ вкладках** (Опт сейчас использует `toast.success`
  без рефетча — привести к Подряд/Агент). Затирание общего профиля (`resetProfile`) — **оставить**
  (решение №3, намеренно).
- **JSX-совместимость (Конституция §III)**: хук возвращает `useCallback`-обработчики; читает сторы через
  `getState()`; диалоги — только `confirmDialog`/`toast` (без `window.confirm`). Вкладко-специфичные шаги
  (`setGlobalMass('')`, `setMassActionLoss('')`) прокидываются через `extras`.
- **Разница, которую сохранить**: Опт не имеет `massActionLoss`; Подряд/Агент имеют. `extras.reset()`
  инкапсулирует эти локальные `setState`-и вкладки.
- **Alternatives rejected**: чинить рефетч точечно в трёх копиях — оставляет дубль и риск нового
  расхождения; отклонено (выносим один раз).
- **Проверка**: тест «reset → `fetchAllSheets` вызван» (мок) на всех трёх вкладках; профиль/сделка очищены.

---

## D5. SWR-устойчивость (часть E, REQ-5.5)

- **Decision (revalidate-on-focus)**: `useEffect` в `App` навешивает слушатель на **`window`**
  (`window.addEventListener('focus', revalidate)` + `visibilitychange` через `document`? — см. ниже) с
  `cleanup`, вызывающим `removeEventListener`. Ревалидация = фоновый `void fetchAllSheets().catch(...)`.
- **Разбор запрета нативных слушателей (Конституция §III + ESLint)**: `eslint.config.js` запрещает
  **именно `document.addEventListener`** (`no-restricted-properties` + `no-restricted-syntax`, `object:
  'document'`) и `alert/confirm/prompt`. `window.addEventListener` **не** ограничен. REQ-5.5 прямо гласит
  «через `useEffect` (жизненный цикл, **не `document.addEventListener`** в бизнес-коде)» — то есть
  предписанный путь: слушатель **`window`-уровня внутри `useEffect`**, lint-чистый, БЕЗ нового
  `eslint-disable` (что согласуется с целью Фазы 5 — снимать disable, не добавлять). Для сигнала «вкладка
  снова активна» используем `window` `focus` (надёжно, стандартно). `visibilitychange` живёт на `document`
  → под запретом; поэтому берём `window`-`focus`/`pageshow` как эквивалентный жизненный сигнал. Выбор
  зафиксирован (task-spec: «зафиксировать выбор»).
- **Decision (retry+backoff)**: один retry с backoff внутри `fetchAllSheets` (или тонкой обёртки-вызывателя):
  при сетевой ошибке — подождать `BACKOFF_MS`, повторить один раз; при повторном провале — обычная ветка
  ошибки (кэш/тост).
- **Decision (AbortController)**: `fetchAllSheets(signal?)` принимает `AbortSignal`; `App`-`useEffect`
  создаёт `AbortController`, прокидывает `signal` в `fetch`, в `cleanup` — `controller.abort()`. `AbortError`
  НЕ показывается как сетевая ошибка (проверка `signal.aborted`/`err.name==='AbortError'`).
- **Decision (диагностика по листам)**: вместо `responses.every(res.ok)` — собрать `failed = SHEETS.filter(
  (s,i)=>!responses[i].ok).map(s=>({sheet:s.name,status:responses[i].status}))`; при непустом `failed` —
  `throw new SheetsFetchError(failed)`; тост/лог перечисляет проблемные листы и статусы.
- **Alternatives rejected**:
  - *`document.addEventListener('visibilitychange')`* — прямо запрещён lint/конституцией; отклонено.
  - *Полный отказ от ревалидации (только кнопка refresh)* — документированный fallback task-spec, но не
    требуется: `window`-`focus` в `useEffect` удовлетворяет REQ-5.5 без нарушения lint. Оставляем как
    запасной вариант, если ревью сочтёт `window`-listener недопустимым.
- **Проверка**: тест retry (первый `fetch` reject → второй ok → данные загружены); тест abort (unmount до
  резолва → нет setState, `abort()` вызван); тест диагностики (один лист non-OK → ошибка содержит
  `{sheet,status}`).

---

## D6. Tech-auth session-only (часть F, REQ-5.6)

- **Decision (session-only)**: `useAppStore.persist.partialize` **исключает `isTechAuth`** → флаг не
  персистится, после перезагрузки `false` (доступ не переживает reload). Это дефолт и рекомендация
  владельца (task-spec: «session-only … редактор сырых данных не должен переживать перезагрузку»).
- **Decision (единый вход без нативных диалогов)**: заменить `window.prompt`/`alert` в `App.tsx` (кнопка
  замка) на приложенческую форму ввода пароля (модалка на базе `@headlessui/react`, как `GlobalConfirmProvider`)
  ИЛИ спец-`GlobalConfirm`-подобный `usePasswordPrompt`. Один источник пароля — `TECH_PASSWORD` (`shared.tsx:213`).
  Единый путь входа: и кнопка-замок, и любой другой вход зовут один хелпер `requestTechAccess()`. Снять
  `eslint-disable no-restricted-globals -- Фаза 5` на `alert` (`App.tsx:100`) и убрать `window.prompt`.
- **Форма пароля**: тип `password` (без раскрытия ПДн в DOM-логах), закрытие по Esc/`onCancel`, неверный
  пароль — inline-сообщение в модалке или `toast.error` (не `alert`). Ввод пароля пользователем в поле —
  это НЕ «Claude вводит креды»; это штатный UI (правило безопасности касается автозаполнения агентом, не
  пользовательской формы).
- **Alternatives rejected**: сохранять `isTechAuth` в persist — риск доступа к редактору сырых данных без
  повторной аутентификации; отклонено (session-only по умолчанию).
- **Проверка**: тест session-only (`setState isTechAuth:true` → сериализация persist не содержит
  `isTechAuth` → после ре-гидрации `false`); `grep` `window.prompt|alert(` в `src/App.tsx` = 0;
  `lint` без `no-restricted-globals`-disable.

---

## Сводная трассировка REQ → решение → проверка

| REQ | Часть | Решение | Проверка |
|---|---|---|---|
| REQ-5.1 | B | `createDealStore<TRowInput>`; 3 обёртки; split+persist | store-тесты undo/redo/mass; golden `reverse-margin` неизменен |
| REQ-5.2 | C | `partialize` (без past/future) + частичный `migrate` + `pruneOrphans` once-on-load | тест гидрации старой версии/orphan-ключей |
| REQ-5.3 | A | один `fetchAllSheets` в `shared`; ленивый терм; убрать init стора | `grep`=1; тест «нет записи globalPaymentTerm» |
| REQ-5.4 | D | `useDealActions.handleResetAll` → рефетч ВЕЗДЕ; профиль затирается | тест reset→fetch на 3 вкладках |
| REQ-5.5 | E | `window`-focus revalidate в useEffect; retry+backoff; AbortController; пер-лист ошибки | тесты retry/abort/диагностики |
| REQ-5.6 | F | `isTechAuth` вне persist; форма вместо prompt/alert; disable снят | тест session-only; grep prompt/alert=0 |

## Открытые вопросы владельцу (не блокируют реализацию — дефолты выбраны)

- **SWR-listener**: выбран `window`-`focus` в `useEffect` (lint-чистый, REQ-5.5 «не document»). Если ревью
  настаивает на «никаких нативных слушателей вообще» — fallback: только retry/backoff + существующая кнопка
  refresh (без листенера). Дефолт — с листенером.
- **tech-auth**: session-only (дефолт/рекомендация). Persisted — только по явному решению владельца.
