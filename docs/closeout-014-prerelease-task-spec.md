# Task-spec: Closeout 014 — пред-релизные фиксы (flaky-тест + PDF-прайс клиент/ИНН + гейты 013)

_По шаблону [templates/task-spec.md](../templates/task-spec.md). Пре-релизный closeout из
[release-readiness.md](release-readiness.md). Объединяет три пункта (#1 flaky, #2 гейты 013, #3 ИНН).
Смешанное: **[=]** flaky/гейты · **[Δ]** PDF-прайс. Небольшая фича — под-коммит на часть._

## Модель и эффорт (экономия токенов)

- **База: Sonnet, эффорт medium** — правки малы и локальны, под сеткой golden + tsc/lint.
- Переключений нет. Гейты `formula-verifier`/`code-reviewer` — на Opus (пин).

## Что нужно сделать

Закрыть три пред-релизных пункта одной фичей: (A) починить flaky-тест; (B) убрать клиента+ИНН из
**PDF-прайса** (решение владельца — выровнять с XLSX); (C) прогнать пропущенные для 013 гейты
`/speckit-verify` + `/speckit-review`, покрыв заодно 013+014.

## Зачем это нужно

Flaky-тест на блокирующем CI-гейте изредка красит пайплайн MR; PDF-прайс печатает Клиент/ИНН, а
XLSX-прайс — нет (прайс — обезличенный каталог, решение владельца: убрать из PDF); 013 не прошёл
verify/review (паритет с остальными фичами). Всё — до релиза в upstream.

## Что входит (части A→B→C; под-коммит на часть)

**A. Flaky-тест [=]** — `tests/unit/fetch-single-source.test.ts`, тест «дубль fetchAllSheets удалён из
App.tsx» (`~:54`): `await import('../../src/App')` тянет весь граф (+`@react-pdf`/`exceljs`) и под нагрузкой
> дефолтных 5000 мс. Фикс: per-test timeout `20000` (3-й арг `it(..., async () => {...}, 20000)`). Test-only,
поведение не меняет. (Не глобальный `testTimeout` — точечно, чтобы не маскировать другие медленные тесты.)

**B. Убрать Клиент/ИНН из PDF-прайса [Δ]** — ТОЛЬКО прайс-лист PDF, все три вкладки:
- `PriceListPDF` (Опт, `documents.tsx:239–262`) — удалить блок рендера Клиент/ИНН (`~:256–262`) и props
  `clientName`/`clientInn` из сигнатуры; в `downloadPriceListPDF` (`:640–641`) убрать хардкод
  `clientName="" clientInn=""` из JSX.
- `ContractPriceListPDF` (`:418–439`) — удалить блок + props; в `downloadContractPriceListPDF` убрать
  передачу `clientName`/`clientInn` из сигнатуры и из вызова во вкладке (ContractTab).
- `AgencyPriceListPDF` (`:555–578`) — то же; `downloadAgencyPriceListPDF` + вызов в AgencyTab.
- **NB:** гейт 013 (`noUnusedParameters`) заставит убрать args чисто — оставленный неиспользуемый параметр
  даст ошибку `tsc`/`lint`. Это forcing function, а не проблема.
- **НЕ трогать:** `SpecificationPDF`/`ContractSpecificationPDF`/`AgencySpecificationPDF`, все `InternalApproval`,
  любой XLSX — там Клиент/ИНН легитимны (клиент-привязанные документы).

**C. Гейты 013 (паритет) [процесс]** — прогнать `/speckit-verify` (formula-verifier: расчёт не тронут ни
013, ни 014) и `/speckit-review` (code-reviewer) так, чтобы покрыть и diff 013 (пропустил эти гейты), и 014.
Практически: review диффа с конца фичи 012 (`git diff <012-tip>..HEAD`) — закрывает 013 и 014 разом.

## Как понять, что задача готова

- [ ] `npm test` — **232/232** зелёные (flaky устранён; повторный прогон стабилен).
- [ ] PDF-прайс (Опт/Подряд/Агент) НЕ содержит Клиент/ИНН; Specification/InternalApproval/XLSX — без изменений.
- [ ] Нет неиспользуемых `clientName`/`clientInn` (гейт 013 зелёный: `tsc --noEmit` = 0, `lint` = 0).
- [ ] **golden:** изменён ТОЛЬКО `document-payload` для Contract/Agency прайса (ушли args `clientName`/`clientInn`);
      Опт-прайс, `dealCalculations`/`edge-cases`/`reverse-margin` — байт-в-байт. Каждый сдвиг задокументирован.
- [ ] `typecheck:strict`/`lint`/`test` зелёные.
- [ ] `formula-verifier` (расчёт не тронут, 013+014) + `code-review` (013+014 diff) — PASS.

## Что точно не входит

- Клиент/ИНН в Specification/InternalApproval/XLSX — остаются (легитимны).
- Любые правки формул/расчёта; продуктовые инициативы (Google Apps Script, серверный tech-auth).
- Ручной smoke (SC-010) — уже выполнен владельцем (OK); релиз в upstream — отдельный шаг.

## Ограничения

- **Только PDF-прайс** меняет вывод (убираются Клиент/ИНН). Больше ничего в поведении.
- golden: измениться должен только Contract/Agency price-list payload; всё прочее — пусто.
- Строгий стек не меняется. Гейт `guard-src`: открыть фичу `/speckit-specify` (014) перед правкой `src/`.

## Требования и трассировка

- `REQ-014.1` — flaky устранён → проверка: `npm test` 232/232, стабильно на повторе.
- `REQ-014.2` — Клиент/ИНН убраны из 3 PDF-прайсов, args сняты (нет unused) → проверка: grep в price-list
  PDF без `clientName`/`clientInn`; `tsc`/`lint` 0; Specification/XLSX не тронуты.
- `REQ-014.3` — поведение вне прайса сохранено → проверка: golden — только Contract/Agency price-list payload,
  остальное байт-в-байт; `formula-verifier` PASS.
- `REQ-014.4` — гейты 013+014 пройдены → проверка: `/speckit-analyze`(014) + `formula-verifier` + `code-review` PASS.

## Риск

**Низкий.** Правки малы, локальны, под golden + новым дед-код гейтом. Ловушки: (1) снять args, а не только
рендер (иначе `noUnusedParameters` краснеет) — это и нужно; (2) не задеть Specification/InternalApproval
(там Клиент/ИНН нужны) — менять строго price-list компоненты; (3) обновить только целевые
Contract/Agency-price-list снапшоты, Опт/расчёт не трогать.

## Что нужно проверить перед сдачей

- `git diff tests/golden/__snapshots__/` — только Contract/Agency price-list payload (client/ИНН removed);
  `dealCalculations`/`edge-cases`/`reverse-margin`/Опт-payload — пусто.
- `typecheck:strict`/`lint`/`test` (232/232) зелёные; PDF-прайс без Клиент/ИНН, спец/согласование/XLSX целы.
- `formula-verifier` + `code-review` (Opus) PASS, покрыв 013+014. Обновить `release-readiness.md` (снять блокеры #1/#2/#3).

## Допустимые отклонения

- Если `import('../../src/App')` окажется хронически медленным и на 20000 мс — вынести проверку «App не
  реэкспортирует fetchAllSheets» на статический анализ исходника (без импорта графа); зафиксировать приём.
- Если у Contract/Agency `downloadPriceList*` клиент передаётся из общего места — убрать в источнике, не плодя
  `_`-заглушки; цель — ноль неиспользуемых args.
