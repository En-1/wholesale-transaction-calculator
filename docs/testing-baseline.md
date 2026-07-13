# Тестовая база (testing baseline)

Конвенции по проверкам и тестам калькулятора. На них опираются Definition of Done и опциональные
PostToolUse-хуки (`.claude/hooks/posttool-check.mjs`).

## Команды (`package.json`)

| Команда | Сейчас | Цель |
|---|---|---|
| `npm run typecheck:strict` | **реальный** `tsc --noEmit`, `strict:true`, 0 ошибок (Фаза 0) | зелёный = DoD |
| `npm run lint` | **реальный** `eslint . --max-warnings=0` (flat config, Фаза 0) | зелёный = DoD |
| `npm test` | **реальный** `vitest run --passWithNoTests` (Фаза 0; тестов формул пока нет) | vitest (unit/интеграционные) |
| `npm run test:golden` | **нет** | golden-master для расчёта (Фаза 1, см. ниже) |

- Echo-заглушка `typecheck` удалена (Фаза 0). `typecheck:strict` — единственный источник истины по типам; `tsconfig.json` переведён на `strict:true`.
- ESLint энфорсит стек (конституция §II–III): `react-hooks/exhaustive-deps=error`, запрет DOM-мутаций и нативных диалогов (`no-restricted-*`). Пред-существующие нарушения (нативный `mousedown` меню металлов, `alert` тех-раздела, спорные deps) забейслайнены inline-комментариями `// eslint-disable-next-line … -- Фаза N` со ссылкой на роадмап; правятся в соответствующих фазах.
- `@typescript-eslint/no-explicit-any=warn`, baseline (off) на файлах с легаси-`any`: `documents.tsx`, `ClientEditBlock`/`migrate` в табах и `shared.tsx`; ужесточение до `error` — по мере дотипизации (Фаза 4).
- Тесты живут в `tests/` (когда появятся), отдельно от `src/`.

## CI-гейты — сразу блокирующие (без ramp)

CI-стадии `check`/`test` включаются **блокирующими с первого дня** — без `allow_failure`-ramp и без
ручного шага «снять после зелёного». В двухконтурной модели это безопасно: на форке работа идёт прямо
в `main`, merge-гейта там нет → красный пайплайн ничего не блокирует, только сигналит; настоящий
блокирующий гейт — **MR форк → upstream** (туда уезжает тот же `.gitlab-ci.yml`, красный не пускает).
`.fork_guard` на `check`/`test` не распространяется — ранняя обратная связь нужна и на форке.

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

- **авто-`typecheck:strict` после правок `src/**`** — предусловие выполнено (Фаза 0: `typecheck:strict` зелёный при `strict:true`). Можно подключать; либо отложить до Фазы 1, чтобы включить оба хука разом.
- **авто-`test:golden` при изменении расчётных файлов** — включать, когда заведён golden-master (Фаза 1).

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
на правки, затрагивающие захардкоженный `TECH_PASSWORD` — это ожидаемо. В Фазе 0 пароль сведён к
**единственному источнику** (`export TECH_PASSWORD` в `shared.tsx`; `App.tsx` импортирует его). Реальная
защита тех-раздела — на бэкенде (эскалация, вне фронта). Endpoint внешнего API вынесен в
`import.meta.env.VITE_SCRIPT_URL` (fallback — литерал в `shared.tsx`).
