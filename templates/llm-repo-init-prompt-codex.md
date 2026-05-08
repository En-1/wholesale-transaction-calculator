# Специфика агента: Codex

Этот блок добавляется к [llm-repo-init-prompt.md](llm-repo-init-prompt.md) при инициализации репозитория **Codex**. Скопируйте универсальную часть, затем приложите блок ниже.

---

## Специфика Codex

### AGENTS.md в корне проекта

Codex читает `AGENTS.md` (либо `CODEX.md`/`.codex/agent.md` в зависимости от версии) как стартовый контекст. Создай `AGENTS.md` со следующими разделами:

- что это за проект (1-2 предложения);
- стек и основные ограничения;
- ссылки: `docs/01-start-here.md`, `ai/constraints.md`, `ai/self-checks.md`, `templates/task-spec.md`;
- правило безопасности: «не хранить секреты в репозитории, не запускать прод-выкладку самостоятельно».

### MCP-конфигурация

MCP для Codex настраивается в пользовательском `~/.codex/config.toml`. В сам репозиторий конфиг не коммитится. В `README.md` или `AGENTS.md` подскажи пользователю, как добавить серверы:

```toml
[features]
"rmcp_client" = true

[mcp_servers.gitlab]
url = "http://10.0.3.71:8990/mcp"

[mcp_servers."service-catalog"]
url = "http://10.0.3.71:8991/mcp"
```

### Скиллы

В Codex нет каталога `.claude/skills/`. Вместо копирования скиллов:

1. В `AGENTS.md` укажи ссылки на актуальные документы стандарта: `ai/constraints.md`, `ai/self-checks.md`, `docs/01-start-here.md`, `templates/task-spec.md`.
2. Если в проекте используется spec-driven (spec-kit), установи CLI отдельно по инструкции в `docs/03-initialize-new-repo.md`.

### Структура каталогов проекта

```text
README.md
AGENTS.md
docs/
  00-index.md
  project-profile.md
  deployment-profile.md
  service-catalog-entry.yml
ai/
  constraints.md
  allowed-tools.md
  self-checks.md
  output-format.md
  anti-patterns.md
  escalation-rules.md
templates/
.gitlab-ci.yml
CODEOWNERS
```
