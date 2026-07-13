# Implementation Plan: Фаза 0 — реальные гейты качества и гигиена

**Branch**: `006-quality-gates` (форк: `origin/main`) | **Date**: 2026-07-13 | **Spec**: [spec.md](spec.md)

**Input**: [spec.md](spec.md); авторитетный источник требований — [docs/phase-0-task-spec.md](../../docs/phase-0-task-spec.md).

## Summary

Включить реальные гейты качества (typecheck:strict, ESLint flat-config, vitest) локально и в CI,
починив 6 измеренных поведение-эквивалентных ошибок типов, и выполнить гигиену (env-endpoint, единый
пароль, мёртвый код). Финансовое поведение не меняется. Риск низкий.

## Technical Context

**Language/Version**: TypeScript ~5.5.4, target ES2022
**Primary Dependencies**: React 18.3, Vite 5.4, Tailwind 3.4, Zustand 4.5 (стек зафиксирован, не меняется)
**Storage**: N/A (внешний API — источник прайса/скоринга/акций)
**Testing**: vitest (добавляется этой фичей); golden-master — Фаза 1, вне объёма
**Target Platform**: SPA в браузере
**Project Type**: single (плоский `src/`)
**Constraints**: behavior-preserving; финансовые числа не меняются (FR-007)
**Scale/Scope**: 4 файла `src/` (6 строк типо-фиксов) + конфиги тулинга (tsconfig, eslint, package.json, CI, .env.example)

## Constitution Check

*GATE: пройден.*

- **I. Точность расчёта** — не затрагивается: все правки типо-эквивалентны, формулы в `useMemo` не трогаются; экран == документ сохраняется. Проверка — ручная сверка (FR-007), т.к. golden ещё нет.
- **II. Фиксированный стек** — не расширяется: ESLint/vitest — dev-инструменты, не рантайм-зависимости стека; никаких новых UI/чарт-библиотек. ESLint энфорсит правила стека, сам их не нарушает.
- **III. Плоская архитектура** — сохраняется.
- Гейт `guard-src` — открыт активной фичей (`.specify/feature.json`).

Нарушений нет → Complexity Tracking пуст.

## Project Structure

### Documentation (this feature)

```text
specs/006-quality-gates/
├── plan.md
├── spec.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks (следующий шаг)
```

### Source Code (repository root)

```text
src/
├── AgencyTab.tsx      # строки 875 (Лoom→Лом), 1001 (rawValue.result ?? null)
├── ContractTab.tsx    # строка 853 (rawValue.result ?? null)
├── WholesaleTab.tsx   # строки 929 (pg ?? ''), 1048 (rawValue.result ?? null)
├── shared.tsx         # 1111 ref-каст; TECH_PASSWORD экспорт; SCRIPT_URL→env; мёртвый isLoading
└── App.tsx            # импорт TECH_PASSWORD вместо второго литерала (~:96)

# Конфиги тулинга (корень):
tsconfig.json          # noImplicitAny→strictNullChecks→strict
package.json           # typecheck/lint/test → реальные команды; +vitest, +eslint deps
eslint.config.js       # НОВЫЙ flat-config
.gitlab-ci.yml         # check/test → реальные команды, allow_failure ramp
.env.example           # +VITE_SCRIPT_URL
docs/testing-baseline.md  # обновить: typecheck больше не заглушка
```

**Structure Decision**: single-project, плоский `src/` (соответствует конституции III).

## Complexity Tracking

Нарушений конституции нет — таблица не заполняется.
