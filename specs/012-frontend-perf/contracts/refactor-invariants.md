# Contract: инварианты рефактора Фазы 6 (фича 012)

Behavior-preserving рефактор. «Контракт» = то, что **обязано остаться неизменным**. Нарушение любого
пункта = регрессия → STOP.

## INV-1. Числа расчёта неизменны

- `git diff tests/golden/__snapshots__/` — **пуст**, единственное допустимое исключение: **удаление ключа
  `basePriceDisplay`** из снапшотов (значения прочих величин байт-в-байт).
- Формулы `calc.ts` не меняются по значениям; удаляется только неиспользуемое поле `basePriceDisplay`.
- Проверка: `npm run test:golden` зелёный; ручной review diff снапшотов = только исчезновение
  `basePriceDisplay`-строк.

## INV-2. Payload документов неизменен

- Аргументы `download*` (PriceList, InternalApproval; PDF/XLSX) для 3 вкладок — та же форма и значения
  (кроме отсутствия `basePriceDisplay`, которое документы и так не читали).
- Проверка: golden `document-payload.test.tsx` зелёный (кроме удаления ключа).
- Декомпозиция монолита НЕ меняет проп-контракт `clientName`/`clientInn`/`totalShipment*` → `download*`.

## INV-3. Поведение UI сохранено

- Меню металлов: открытие/мультивыбор/закрытие по клику-вне и Escape — как прежде (теперь через
  `UiPopover`, без нативного listener).
- `handleWheel`: прокрутка колесом действует только когда поле в фокусе — как прежде (теперь по React-
  флагу, не `document.activeElement`).
- Импорт XLSX: результат парсинга/значения строк идентичны; добавлены только индикация/guard/тост.
- Модалки export/scoring/price: открываются/закрываются как прежде (удаление `isModalReady` не меняет
  видимый результат — прогрессивный рендер и так не работал).
- Промо-бейдж/фон строки: **исправление залипания** (строка перерисовывается при смене `isPromoApplied`) —
  это фикс визуального бага, не изменение чисел.

## INV-4. Поведение состояния/сети/persist сохранено

- undo/redo/history/mass-action/reset — без изменений (Фаза 5 не переигрывается).
- `migrate`/`partialize`: гидрация даёт тот же результат (упрощение else / whitelist полей не меняет
  наблюдаемое состояние — `merge` и так чистит `past/future`; функции и так не сериализовались).
- In-flight guard фокус-ревалидации: успешная загрузка и семантика ошибок те же; убирается лишь
  дублирующий параллельный запрос.
- SWR (retry/backoff/AbortController/пер-лист диагностика, Фаза 5) — не трогаем.

## INV-5. Строгий стек соблюдён (и усилен)

- Нет `document.addEventListener` / `document.activeElement` / `document.getElementById` / `querySelector`
  в `src/` (grep пуст). Соответствующие `eslint-disable` (`no-restricted-syntax/properties/globals`) сняты.
- Функциональный React, Tailwind utility-only, inline SVG, split-zustand, flat-структура — сохранены.
  Новых файлов не создаём; memo-компоненты — в файлах вкладок/`shared.tsx`.
- Новых внешних зависимостей нет.

## INV-6. Зелёные гейты

- `npm run typecheck:strict` — 0 ошибок.
- `npm run lint` — 0 warnings (`--max-warnings=0`).
- `npm test` — все зелёные (golden + unit; unit calc.docFields обновлён под удаление поля).
- `formula-verifier` — PASS (неизменность расчёта). `code-review` (Opus) — PASS.

## Проверочные grep-и (должны быть ПУСТЫ в src/ после фазы)

```
document\.addEventListener
document\.activeElement
isModalReady
basePriceDisplay        # (в src/ и tests/, кроме истории git)
eslint-disable.*no-restricted-(syntax|properties|globals)   # для меню металлов/wheel
```
