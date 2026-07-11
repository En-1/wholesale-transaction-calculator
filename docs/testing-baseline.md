# Тестовая база (testing baseline)

Конвенции по проверкам и тестам калькулятора. На них опираются Definition of Done и опциональные
PostToolUse-хуки (`.claude/hooks/posttool-check.mjs`).

## Команды (`package.json`)

| Команда | Сейчас | Цель |
|---|---|---|
| `npm run typecheck` | заглушка (`echo … && exit 0`) — отложено из-за известных TS-ошибок | вернуть на реальный `tsc --noEmit`, когда долг закрыт |
| `npm run typecheck:strict` | **реальный** `tsc --noEmit`; сейчас 6 известных TS-ошибок | зелёный = DoD |
| `npm run lint` | заглушка — eslint ещё не настроен | подключить eslint (через `/speckit-plan`) |
| `npm test` | заглушка — тестов нет | vitest (unit/интеграционные) |
| `npm run test:golden` | **нет** | golden-master для расчёта (см. ниже) |

- `typecheck:strict` — источник истины по типам; довести до зелёного отдельным task-spec (известные ошибки в `ContractTab.tsx` / `WholesaleTab.tsx`).
- Тесты живут в `tests/` (когда появятся), отдельно от `src/`.

## Golden-master (характеристические тесты) — приоритет

Продукт критичен к расчёту (Конституция, Принцип I: числа на экране и в документах совпадают
бит-в-бит). До любого рефакторинга расчётных модулей нужно зафиксировать текущее поведение:

- эталонные входы (наборы сделок по вкладкам Wholesale / Contract / Agency) → эталонные выходы —
  снапшот результата `dealCalculations`, `paymentSchedule`, сводного борда и экспортов `documents.tsx`;
- любой diff выхода = падение теста → изменение обязано быть осознанным и отражённым в трассе `REQ → код → проверка`;
- назначение: заморозить поведение legacy-расчёта (юнит-тестов пока нет), чтобы правки формул были безопасны.

`test:golden` — подмножество для расчётных модулей; `test` — общие unit/интеграционные.

## Хуки (когда включать)

Файл `.claude/hooks/posttool-check.mjs` уже скопирован, но **намеренно не подключён** в `settings.json`:

- **авто-`typecheck:strict` после правок `src/**`** — включать, когда `typecheck:strict` станет зелёным (иначе хук будет падать на 6 известных ошибках при каждой правке);
- **авто-`test:golden` при изменении расчётных файлов** — включать, когда заведён golden-master.

Когда условия выполнены, добавить в `.claude/settings.json` секцию `PostToolUse` (matcher `Edit|Write`):

```json
"PostToolUse": [
  {
    "matcher": "Edit|Write",
    "hooks": [
      { "type": "command", "command": "node .claude/hooks/posttool-check.mjs \"(^|/)src/\" \"npm run -s typecheck:strict\"" },
      { "type": "command", "command": "node .claude/hooks/posttool-check.mjs \"(^|/)src/.*(shared|WholesaleTab|ContractTab|AgencyTab|documents)\" \"npm run -s test:golden\"" }
    ]
  }
]
```

Активный хук `secret-scan.mjs` (PreToolUse) уже блокирует запись новых секретов; он также среагирует
на правки, затрагивающие захардкоженный `TECH_PASSWORD` — это ожидаемо (известный долг: вынести в env).
