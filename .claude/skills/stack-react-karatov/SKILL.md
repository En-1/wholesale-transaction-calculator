---
name: stack-react-karatov
description: >-
  Стековый скил для реализации на React/TS в этом проекте: строгие правила
  (функциональные компоненты, Tailwind utility-only, inline SVG, сплит zustand,
  без DOM-мутаций, расчёт в useMemo). Подключать после /speckit-plan, когда стек
  зафиксирован. Использовать при написании/правке кода вкладок и общих компонентов.
metadata:
  author: karatov-standard
  source: project-stack
---

Скил активен на фазе реализации (после `/speckit-plan`). Держит код в рамках конституции
проекта (`.specify/memory/constitution.md`, принципы II–III).

## Обязательные правила стека

- **React** — только функциональные компоненты и хуки (`useState`, `useMemo`, `useEffect`,
  `startTransition`); классовых компонентов нет.
- **Tailwind** — только utility-классы; внешние `.css` запрещены, кроме энтрипоинта `src/index.css`.
- **Иконки/графики** — только inline SVG. Lucide, Recharts, Chart.js и подобное — ЗАПРЕЩЕНЫ.
- **Состояние** — `zustand` со сплитом сторов (`useApiStore`, `useAppStore`, `useWholesaleStore`,
  `useContractStore`, `useAgencyStore`, `useConfirmStore`) + `persist`. Новый глобальный стейт кладём
  в подходящий существующий стор, не в ad-hoc.
- **Список библиотек фиксирован**: `@tanstack/react-table`, `@tanstack/react-virtual`,
  `@headlessui/react`, `@floating-ui/react`, `react-number-format`, `@react-pdf/renderer`,
  `exceljs`, `file-saver`, `sonner`. Новая зависимость — только через ADR + `/speckit-plan`.
- **DOM** — никаких `document.getElementById` / `querySelector` и нативных слушателей; только
  синтетические события JSX (`onChange`, `onClick`).
- **Структура** — плоская: `App.tsx`, `shared.tsx`, `*Tab.tsx`, `documents.tsx`. Общее — в `shared.tsx`.
- **Расчёт** — вся математика в `useMemo`, изолирована по вкладкам; сводный борд — ровно 4 строки
  (Товарооборот, Валовая маржа, Чистая маржа, Маржинальность). Экран и документ (`documents.tsx`)
  обязаны совпадать.
- **Ввод чисел** — через `react-number-format` (`NumberInput` в `shared.tsx`), не сырой `<input>`.
- **Таблицы** — `@tanstack/react-table` + виртуализация `@tanstack/react-virtual`.

## Правки расчёта

Любая правка формул — только по `task-spec`/фиче, с трассой REQ → код → проверка, затем `/speckit-verify`.

## Мини-чеклист перед сдачей кода

- [ ] Нет классовых компонентов; нет внешних `.css` (кроме `index.css`); нет запрещённых библиотек.
- [ ] Иконки/графики — inline SVG.
- [ ] Новый стейт — в существующий zustand-стор; нет прямых DOM-мутаций и нативных слушателей.
- [ ] Расчёт в `useMemo`, изоляция по вкладкам, борд 4 строки, экран == документ.
- [ ] `typecheck:strict` проходит (автотестов нет — сверка ручным пересчётом + `/speckit-verify`).
