# Специфика агента: Claude Code

Этот блок добавляется к [llm-repo-init-prompt.md](llm-repo-init-prompt.md) при инициализации репозитория **Claude Code**. Скопируйте универсальную часть, затем приложите блок ниже.

---

## Специфика Claude Code

### Скиллы

1. Скопируй обязательный набор скиллов из `skills/` стандарта в `.claude/skills/` нового проекта. Состав и правила — `skills/README.md` стандарта.
2. Перечисли скопированные скиллы в результате с краткой подписью «когда вызывать».
3. Стековые скиллы (Go, React, 1С, DB и т.п.) подключай **после** `/speckit-plan`, по результатам выбора стека.

### CLAUDE.md в корне проекта

Создай файл `CLAUDE.md` со следующими разделами:

- что это за проект (1-2 предложения);
- стек и основные ограничения;
- ссылки: `docs/01-start-here.md`, `ai/constraints.md`, `ai/self-checks.md`, `templates/task-spec.md`;
- правило безопасности: «не хранить секреты в репозитории, не запускать прод-выкладку самостоятельно».

Файл должен быть коротким — это быстрый контекст, а не дублирование документации.

### MCP-конфигурация

Создай `.claude/mcp.json` (либо подскажи пользователю, как добавить серверы в его пользовательский `claude_code_config.json`):

```json
{
  "mcpServers": {
    "gitlab": { "transport": "sse", "url": "http://10.0.3.71:8990/mcp" },
    "service-catalog": { "transport": "sse", "url": "http://10.0.3.71:8991/mcp" }
  }
}
```

### Структура каталогов проекта

```text
README.md
CLAUDE.md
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
.claude/
  skills/
  mcp.json    # либо настроено в пользовательском конфиге
templates/
.gitlab-ci.yml
CODEOWNERS
```
