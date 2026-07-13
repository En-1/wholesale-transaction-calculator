# Data Model: Фаза 0

Фича — инфраструктурная (тулинг/гигиена). Доменных сущностей и изменений модели данных **нет**.
Финансовые структуры (`CalcResult`, `ApiDataSnapshot`, deal-сторы) не меняются — behavior-preserving.

## Конфигурационные артефакты (не доменные сущности)

| Артефакт | Роль | Изменение |
|----------|------|-----------|
| `package.json` scripts | typecheck/lint/test | echo-заглушки → реальные команды |
| `tsconfig.json` compilerOptions | строгость типов | `strict:true` (поэтапно) |
| `eslint.config.js` | правила линта | НОВЫЙ flat-config |
| `.gitlab-ci.yml` check/test | CI-гейты | реальные команды, `allow_failure` ramp |
| `import.meta.env.VITE_SCRIPT_URL` | endpoint внешнего API | новый env-вход с fallback |
| `.env.example` | шаблон env | += `VITE_SCRIPT_URL` |

## Инвариант

`ApiDataSnapshot` и все расчётные типы — без изменений. Лист `Metal` (часть снапшота) может быть
убран из фетча только если подтверждено, что нигде не используется (D7); это не меняет числа.
