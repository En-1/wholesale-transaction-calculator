---
name: speckit-verify
description: >-
  Кодовый гейт перед MR: независимая проверка корректности расчёта. Запускает
  субагента formula-verifier на текущей фиче, собирает трассу REQ→код→проверка и
  вердикт, блокирует MR при FAIL или недокументированной формуле. Вызывать после
  /speckit-implement, до /speckit-review и MR.
metadata:
  author: karatov-standard
  source: project
---

Цель — замкнуть принцип I конституции (REQ → код → проверка) автоматически, а не «по памяти».

Шаги:

1. Определи текущую фичу: прочитай `.specify/feature.json` → `feature_directory`, возьми оттуда
   `spec.md`. Нет `feature.json` — СТОП: скажи запустить `/speckit-specify` (или указать фичу).
2. Запусти субагента `formula-verifier` (Agent, `subagent_type: formula-verifier`) с задачей:
   «Проверь расчёт для фичи <feature_directory> против REQ из spec.md — трасса REQ→код→проверка,
   ручной пересчёт на конкретных входах, `typecheck:strict`, сверка "экран == документ".
   Верни таблицу и вердикт PASS/FAIL по каждому REQ.»
3. Собери вердикт. Если любой REQ = FAIL, либо формула без REQ, либо verifier эскалировал
   (формула ≠ spec/прайс) — это **ПРОВАЛ ГЕЙТА**: выведи находки, добро на MR НЕ давай.
4. Все REQ = PASS — выведи трассу как артефакт для `ai/self-checks.md` (п.9) и MR.

Вывод: таблица REQ→код→проверка от formula-verifier + вердикт гейта (PASS / BLOCK) +
что обязан перепроверить человек.
