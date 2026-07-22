# Готовность к релизу — рефакторинг КалькуляторОПТ (фичи 006–013)

_По шаблону [../templates/release-readiness.md](../templates/release-readiness.md). Собрано для MR
`origin/main → upstream/main` (`ai_dev/transaction-calculator`) при поднятии версии. Заполнить галочки
пред-релизных блокеров перед созданием MR._

## Что выкладываем

Полный роадмап рефакторинга ([refactoring-roadmap.md](refactoring-roadmap.md), 8/8 тем закрыты) +
closeout. Все фичи — в форке `origin/main`, прошли per-feature SDD-гейты (`/speckit-analyze` +
`formula-verifier` + `code-reviewer`, оба гейта на Opus).

| Фича | Фаза | Суть | Поведение | Тесты |
|---|---|---|---|---|
| 006-quality-gates | 0 | typecheck:strict / ESLint / vitest / CI, env-endpoint, единый пароль | сохранено | раннер |
| 007-golden-master | 1 | характеристические тесты расчёта (заморозка) | сохранено | 97 |
| 008-calc-core | 2 | вынос чистого `src/calc.ts`; дедуп формул | сохранено (golden байт-в-байт) | 156 |
| 009-calc-bugfixes | 3 | 5 краевых багов расчёта | **изменено** (края, по решениям владельца) | 172 |
| 010-doc-single-source | 4 | «документ==экран» + шапка прайса + типизация | **изменено** (вывод документов) | 185 |
| 011-state-resilience | 5 | фабрика стора, persist-migrate, SWR, tech-auth | смешанное | 232 |
| 012-frontend-perf | 6 | мемоизация, дедуп UI, чистка | сохранено | 232 |
| 013-dead-code-gate | closeout | гейт неиспользуемого + чистка | сохранено | 232 |

## Уровень риска

**Средний.** Затронуты расчёт (краевые багфиксы) и клиентские документы, но под сеткой golden-master и
per-phase formula-verifier; **поведение изменено только осознанно** по решениям владельца
([calc-opt-product-decisions](../../.claude/.../memory) / `refactoring-roadmap.md` §Решения). Изменения
стейта/фронтенда — behavior-preserving.

**Пользовательски заметные изменения (для MR-описания и стендового smoke):**
- Расчёт (края, Фаза 3): пустой НДС больше не даёт `NaN` на сделку; скидка >100% обрезается; отрицательная
  скидка (наценка) допустима на всех вкладках; двусторонний клэмп потерь.
- Документы (Фаза 4): базовая цена прайса **без наценки** (PDF выровнен с XLSX/экраном); **шапка прайса**
  с условиями+наценкой; единое округление и представление скидки.
- Доступ/стейт (Фаза 5): тех-раздел **session-only** (пароль вводится заново после перезагрузки); «Очистить
  сделку» рефетчит справочники на всех вкладках.

## Пред-релизные блокеры (закрыть до MR)

- [x] **Фича 014-prerelease** ([closeout-014-prerelease-task-spec.md](closeout-014-prerelease-task-spec.md),
  [specs/014-prerelease/](../specs/014-prerelease/)) — закрыла разом:
  - **#1** flaky-тест — `tests/unit/fetch-single-source.test.ts` (per-test timeout 20000); стабильно
    232/232 на 2+ последовательных прогонах.
  - **#2** гейты 013 — `/speckit-verify` (formula-verifier) + `/speckit-review` (code-reviewer) пройдены
    на диапазоне `git diff 4e0b9df..HEAD` (покрывает 013-dead-code-gate + 014-prerelease разом): оба PASS,
    0 must-fix. Расчётная логика (`src/calc.ts`) не фигурирует в диффе.
  - **#3** Клиент/ИНН убраны из **PDF-прайса** всех трёх вкладок (Опт/Подряд/Агент) — `src/documents.tsx`
    (`PriceListPDF`/`ContractPriceListPDF`/`AgencyPriceListPDF` + `download*PriceListPDF`) и вызовы в
    `ContractTab.tsx`/`AgencyTab.tsx`; Specification/InternalApproval/XLSX не тронуты (легитимны).
  - Golden: изменения только в `document-payload.test.tsx.snap` — убраны 2 пустых поля (clientName/clientInn)
    из Contract/Agency price-list payload; расчётные снапшоты байт-в-байт.
  - Follow-up (вне скоупа 014, не блокер): `_clientInn` — пре-существующий мёртвый параметр в
    `downloadContractPriceListXLSX`/`downloadAgencyPriceListXLSX` (замечание code-reviewer, should-fix) —
    вынесен в отдельную задачу.
- [x] **Ручной стендовый smoke (SC-010)** — выполнен владельцем, OK.
- [ ] **Версия поднята** — `package.json` `0.1.0 → 0.2.0` (рекомендация: minor — осознанные изменения
  вывода/расчёта на краях + мини-фича шапки прайса, без ломающих изменений API). Финально — владелец.

## Что уже проверено

- [x] Автопроверки зелёные: `typecheck:strict` = 0, `lint` (`eslint . --max-warnings=0`) = 0,
  `test` = **232/232**, стабильно на 2+ последовательных прогонах (flaky-тест 014 устранён).
- [x] `git diff tests/golden/__snapshots__/` согласован: расчёт менялся только осознанно (Фаза 3
  `reverse-margin` — 2 Agency-снапшота; Фаза 4 — аддитивно новые поля; Фаза 6 — удаление `basePriceDisplay`;
  014 — 2 пустых поля Клиент/ИНН убраны из Contract/Agency price-list payload); всё остальное байт-в-байт.
- [x] Per-feature гейты `formula-verifier` + `code-reviewer` (Opus) — PASS по каждой фиче 006–012 и разом
  по 013+014 (диапазон `git diff 4e0b9df..HEAD`, см. [specs/014-prerelease/](../specs/014-prerelease/)).
- [x] **Основной сценарий на тестовом стенде (SC-010)** — выполнен владельцем, OK (переключение промо,
  отзывчивость ввода, попап металлов, спиннер импорта, модалки, persist-гидрация, сеть, форма тех-входа).
- [x] Нет блокирующих замечаний (все блокеры выше закрыты; 1 should-fix вынесен в отдельную задачу вне
  скоупа релиза).
- [ ] Сигналы наблюдаемости на тесте — TODO проекта (health-эндпоинты `/healthz`/`/version` не добавлены;
  см. `deployment-profile.md`).

## Трассировка / артефакты (для MR)

Полный маршрут по каждой фиче: `specs/<NNN>/` (spec/plan/tasks/research/data-model) + task-spec
`docs/phase-N-task-spec.md`. Артефакты MR:
- Описание задач: `docs/refactoring-roadmap.md` + `docs/phase-{0..6}-task-spec.md` + `docs/closeout-dead-code-task-spec.md`.
- Анализ: `docs/architecture-review.md` (71 находка → карта на фазы).
- Гейты: `/speckit-analyze` + `formula-verifier` + `code-reviewer` PASS по фичам 006–012 и разом по
  013+014 (см. [specs/014-prerelease/](../specs/014-prerelease/)).
- Трасса `REQ→код→проверка`: в `specs/<NNN>/tasks.md` каждой фичи.

## План выкладки

1. Закрыть пред-релизные блокеры; поднять версию (`0.2.0`).
2. Синхронизировать с боевым: `git fetch upstream && git merge upstream/main` (разрешить конфликты, если есть).
3. MR `origin/main → upstream/main` с приложенными артефактами и галочками гейтов ([шаблон MR](../templates/merge-request-template.md)).
4. После approve — CI upstream: `check`/`test`/`build` → защищённый ручной `deploy_prod` (владелец релиза).
5. Пост-деплой `observe` (smoke `curl` прод-URL).

## План отката

- Redeploy предыдущего тега образа: `docker compose pull && docker compose up -d` с
  `CI_COMMIT_SHORT_SHA=<previous>` (см. `deployment-profile.md`).
- **Особое (расчётный продукт):** если сделка уже зафиксирована/выгружена в документ — откат расчётной
  логики согласовать с владельцем (нельзя молча изменить числа под зафиксированной сделкой). SLA отката —
  TODO владельца.

## Что смотреть после релиза

_Общий дашборд из `deployment-profile.md`; локально ничего не поднимаем._

- Ключевые метрики: HTTP 5xx у Traefik для роутера сервиса; JS-ошибки (Sentry, если подключён).
- Уровень ошибок/пороги: TODO согласовать с владельцем.
- Дашборд: TODO — Grafana RED (nginx) + аналитика по вкладкам.
- Алерты, которые должны молчать: 5xx роутера, спайк JS-ошибок.
- Ключевой пользовательский сценарий: расчёт сделки на 3 вкладках + генерация PDF/XLSX-документов
  совпадают с экраном (Принцип I); особое внимание — база прайса/шапка (Фаза 4) и края скидки/НДС (Фаза 3).
- Окно наблюдения: 15 минут активного + 24 часа мониторинга.
- **Критерии отката:** рост 5xx > 5% / спайк JS-ошибок / явная регрессия расчёта по жалобам менеджеров.

## Кто запускает релиз

- Владелец релиза — **TODO назначить** (`deployment-profile.md`). Прод-выпуск — только защищённый ручной
  job `deploy_prod` в GitLab CI upstream после approve, согласованного с владельцем продукта.
