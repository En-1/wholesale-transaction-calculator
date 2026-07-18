# Data Model: Фаза 5 — состояние, поток данных, устойчивость (011-state-resilience)

Фаза не меняет расчётные типы (`*CalcResult`, `CalculatorRowData`, `ApiDataSnapshot`) и не трогает
`calc.ts`. Ниже — сущности слоя **состояния/сети/доступа**, вводимые/меняемые фазой. Все живут в
`src/shared.tsx` (Конституция §III — общие хелперы/сторы в `shared`).

---

## 1. `createDealStore<TRowInput>` (фабрика deal-стора) — НОВОЕ

Дженерик-фабрика, инкапсулирующая общий каркас deal-стора. Вызывается 3 раза → 3 независимых
persisted-синглтона (split-zustand сохранён).

```text
createDealStore<TRowInput>(config): UseBoundStore<StoreApi<TState>>

config:
  rowInputsKey     : 'rowInputs' | 'contractRowInputs' | 'agencyRowInputs'   // ключ карты строк
  initialState     : базовые вкладко-специфичные поля (фильтры/флаги/дефолты) + rowInputs:{} past:[] future:[]
  makeDefaultInput : (state) => TRowInput      // дефолт строки при mass/global-действиях
  applyMassAction  : (state, visibleRowIds, dealCalculations, constData) => Partial<TState>  // ФОРМУЛА (calc.ts) — специфична
  dealDefaults     : Partial<TState>           // поля, сбрасываемые resetDeal (кроме общего блока)
  filterDefaults   : Partial<TState>           // поля, сбрасываемые resetFilters
  persistName      : string                    // 'wholesale-deal-cache' | 'contract-deal-cache' | 'agency-deal-cache'
  persistVersion   : number                    // 2 | 1 | 1  (не менять — иначе migrate чистит зря)
```

**Общий каркас (из фабрики, идентичен прежнему коду):**

| Экшен | Поведение (дословно) |
|---|---|
| `setRowInput(id, input)` | `{ [key]: { ...s[key], [id]: input } }` |
| `setRowInputs(map)` | `{ [key]: map }` |
| `pushHistory()` | `{ past: [...past, s[key]].slice(-50), future: [] }` |
| `undo()` | если `past.length` — снять последний в `[key]`, текущий → `future[0]` |
| `redo()` | если `future.length` — взять `future[0]` в `[key]`, текущий → `past` |
| `applyGlobalMass(ids, mass)` | по `ids`: `input.massPlan = mass`; `past` push, `future:[]` |
| `applyMassAction(ids, calc, const)` | делегирует в `config.applyMassAction`; `past` push, `future:[]` |
| `resetDeal()` | `{ [key]:{}, past:[], future:[], ...dealDefaults }` |
| `resetFilters()` | по `[key]`: очистить `manualDiscount`/`paymentTerm`/`customLoss` (по наличию) + `...filterDefaults` |
| `pruneOrphans(validRowIds)` | **НОВОЕ**: удалить из `[key]` ключи вне `validRowIds`; вернуть тот же state, если удалять нечего |

**Специфика в обёртках (НЕ в каркасе):** `applyMassAction` (формула); `applyGlobalLoss` (Подряд/Агент);
`setPriceType` (чистит `customLoss`; Агент пересчитывает `goldPrice`); `setGoldPrice`/`setMarginWithMetal`/
`setGlobalPaymentTerm`/`setHistoryMass`/… (простые сеттеры полей вкладки); `setMassAction*`.

**Инвариант**: сигнатуры трёх сторов (`WholesaleStoreState`/`ContractStoreState`/`AgencyStoreState`)
остаются прежними для потребителей (вкладки/тесты импортируют те же `useXStore` с теми же полями/экшенами).

---

## 2. `persist` `migrate` + `partialize` (изменение конфигурации 4 сторов)

### 2.1 Deal-сторы (×3)

```text
partialize(state) → всё, КРОМЕ past/future          // история не персистится
migrate(persisted, version):
  if version !== persistVersion:
    return { ...defaults, ...compatSubset(persisted) }   // сброс несовместимого; активная сделка — если форма совместима
  return { ...persisted, past: [], future: [] }          // на всякий: past/future всегда пусты после гидрации
```

- `compatSubset`: берёт `rowInputs`-карту, если это `Record<string, object>`; иначе `{}`. Фильтры/флаги —
  к дефолтам при несовпадении типа.
- Осиротевшие `rowInputs` (ключи не из текущих `calculatorRows`) чистятся НЕ здесь (нет `calculatorRows` в
  `migrate`), а `pruneOrphans` из вкладки (см. §3).

### 2.2 `useAppStore`

```text
partialize(state) → { activeTab, clientName, clientInn }   // isTechAuth ИСКЛЮЧЁН (session-only, REQ-5.6)
migrate(persisted, version): тривиально (структура плоская); version остаётся 1
```

**Состояние-переход `isTechAuth`:** `false` (старт/после reload) → `true` (успешный ввод пароля в сессии)
→ `false` (перезагрузка страницы — не персистится). Никогда не сохраняется в `localStorage`.

---

## 3. Orphan-прунинг rowInputs (потребление, во вкладке)

```text
row.id = buildRowKey(metal, group)     // group зависит от grouping (calc.ts)
useEffect (once, после готовности API + calculatorRows.length>0):
  store.getState().pruneOrphans(calculatorRows.map(r => r.id))
```

- Запуск ОДИН раз на маунт после первой готовности данных (ref-guard) — чистит накопленные в persist
  orphan-ключи от покинутых группировок; within-session смену группировки НЕ трогает (правки сохраняются
  при просмотре другой группировки).
- Неразрушающая гарантия: `calc.ts` и так читает только `currentInputs[row.id]` — orphans не влияли на
  числа; прунинг лишь убирает мусор из persist и исключает cross-session «оживание».

---

## 4. `useDealActions` (общий хук действий сделки) — НОВОЕ

```text
useDealActions({ store, table, resetProfile, extras }): { handleResetAll, ... }

handleResetAll = useCallback(async () => {
  const ok = await confirmDialog({ title:'Очистка сделки', description:'…профиль клиента?', confirmText:'Очистить', type:'danger' })
  if (!ok) return
  startTransition(() => {
    resetProfile()                 // useAppStore.resetProfile — затирание профиля НАМЕРЕННО (решение №3)
    store.getState().resetDeal()
    table.getColumn('groupName')?.setFilterValue('')
    extras.reset?.()               // setGlobalMass(''), setMassActionLoss('') — вкладко-специфично
  })
  toast.promise(fetchAllSheets(), { loading:'…', success:'…', error:'…' })   // РЕФЕТЧ ВЕЗДЕ (решение №3)
}, [table, ...])
```

- **Инвариант**: рефетч (`toast.promise(fetchAllSheets())`) выполняется на ВСЕХ трёх вкладках (Опт больше
  не исключение). Профиль затирается на всех (намеренно).

---

## 5. `fetchAllSheets` (единый загрузчик) — изменение сигнатуры

```text
export async function fetchAllSheets(signal?: AbortSignal): Promise<void>
  - одна реализация (shared.tsx); App.tsx импортирует
  - НЕ пишет globalPaymentTerm (убрана связанность с useWholesaleStore)
  - всегда throw при ошибке (кроме проглатывания на mount вызывателем)
  - передаёт signal в fetch(...) (AbortController)
  - один retry с backoff при сетевой ошибке
  - при non-OK листах → throw SheetsFetchError(failed: {sheet,status}[])  вместо every(res.ok)
```

### 5.1 `SheetsFetchError` (диагностика по листам) — НОВОЕ

```text
class SheetsFetchError extends Error {
  failed: { sheet: string; status: number }[]
}
```

---

## 6. Тех-доступ: форма ввода пароля — НОВОЕ (UI)

```text
requestTechAccess(): единый путь входа
  - открывает приложенческую форму (модалка @headlessui, паттерн GlobalConfirmProvider) с полем password
  - при вводе === TECH_PASSWORD → useAppStore.setState({ isTechAuth:true, activeTab:'tech' })
  - иначе → inline-ошибка / toast.error (НЕ alert)
  - источник пароля: TECH_PASSWORD (shared.tsx) — единственный
  - НЕ использует window.prompt/window.alert (eslint-disable снят)
```

---

## Что НЕ меняется (границы)

- `calc.ts`, `documents.tsx` (арифметика) — не трогаются; golden байт-в-байт.
- Расчётные типы (`*CalcResult`, `CalculatorRowData`, `TotalMetrics`, `ApiDataSnapshot`) — без изменений.
- `useApiStore` (у него уже есть `migrate` — не трогаем логику, кроме, при необходимости, форматной
  консистентности; менять не планируем).
- Формы `RowInputState`/`ContractRowInputState`/`AgencyRowInputState` — без изменений (фабрика дженерик
  над ними).
