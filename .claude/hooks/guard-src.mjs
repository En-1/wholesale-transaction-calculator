#!/usr/bin/env node
// PreToolUse-гейт: блокирует Edit/Write по src/** без активной задачи.
// Признак активной задачи — наличие .specify/feature.json (фича spec-kit заведена)
// ИЛИ файла-маркера .specify/task-spec.active. Всё, что вне src/, пропускается.
// Скрипт FAIL-OPEN: при любой ошибке разбора — exit 0 (разрешить),
// чтобы баг хука никогда не заблокировал всю работу.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

try {
  const data = JSON.parse(readFileSync(0, 'utf8'));
  const ti = data.tool_input || {};
  const fp = ti.file_path || ti.path || '';
  const norm = String(fp).replace(/\\/g, '/');

  // Не src/ — не наше дело, разрешаем.
  if (!/(^|\/)src\//.test(norm)) process.exit(0);

  const cwd = (data.cwd || process.cwd()).replace(/\\/g, '/');
  const hasFeature = existsSync(join(cwd, '.specify', 'feature.json'));
  const hasTaskSpec = existsSync(join(cwd, '.specify', 'task-spec.active'));
  if (hasFeature || hasTaskSpec) process.exit(0);

  process.stderr.write(
    'ГЕЙТ (конституция, принцип IV): правки в src/ — только через spec-driven поток.\n' +
    'Не найдено активной задачи: нет .specify/feature.json (фича spec-kit) и нет .specify/task-spec.active.\n' +
    'Сначала запусти /speckit-specify (или заведи task-spec и создай маркер .specify/task-spec.active), затем повтори правку.\n'
  );
  process.exit(2);
} catch {
  process.exit(0); // fail-open
}
