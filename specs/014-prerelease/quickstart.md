# Quickstart: проверка Closeout 014 локально

## Часть A — flaky-тест

```bash
npm test -- --run tests/unit/fetch-single-source.test.ts
# повторить 2-3 раза подряд — стабильно зелёный, без таймаутов
```

## Часть B — PDF-прайс без Клиент/ИНН

1. Открыть приложение (`npm run dev`), заполнить минимальную сделку на вкладке «Опт».
2. Сгенерировать PDF прайс-листа — открыть файл, убедиться, что полей «Клиент»/«ИНН» нет.
3. Повторить на вкладках «Подряд» и «Агент».
4. На каждой вкладке сгенерировать Спецификацию и XLSX-прайс — убедиться, что они не изменились
   (Спецификация по-прежнему содержит Клиент/ИНН, XLSX-прайс — как и раньше, без них).

Статическая проверка (без запуска UI):

```bash
grep -n "clientName\|clientInn" src/documents.tsx
# ожидаемо: совпадения только в SpecificationPDF/ContractSpecificationPDF/AgencySpecificationPDF,
# downloadSpecificationPDF/XLSX, downloadContractSpecificationPDF/XLSX,
# downloadAgencySpecificationPDF/XLSX, downloadContractPriceListXLSX, downloadAgencyPriceListXLSX —
# НЕ в PriceListPDF/ContractPriceListPDF/AgencyPriceListPDF или их download*PDF-обвязке.
```

## Часть C — гейты

```bash
git diff <012-tip-sha>..HEAD --stat
# затем /speckit-verify и /speckit-review на этом диапазоне
```

## Полная проверка (DoD)

```bash
npm run typecheck:strict
npm run lint
npm test -- --run
npm run build
git diff tests/golden/__snapshots__/
# ожидаемо: изменения только в Contract/Agency price-list document-payload снапшотах
```
