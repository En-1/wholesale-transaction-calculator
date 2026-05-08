# Прод-выкладка

Каркас для deployment на production Docker host через Traefik. По стандарту:

- сборка и push образа в Container Registry GitLab — стадии `build` / `push`;
- доставка compose на хост и `docker compose pull && up -d` через SSH — стадия `deploy_prod` (manual job из ветки `main`).

Подробности и обоснование — в репозитории стандарта, файл `docs/process/service-deployment-standard.md`.

## Файлы

- [docker-compose.yml](docker-compose.yml) — прод-compose: один сервис `app`, прокинут в сеть `web`, помечен labels Traefik.
- [gitlab-ci.example.yml](gitlab-ci.example.yml) — пример прод-пайплайна (build → push → deploy). На текущем этапе `.gitlab-ci.yml` в корне — это болванка стандарта; этот пример переносится в корень после согласования архитектора.

## Переменные GitLab CI/CD (TODO заполнить)

Создаются в **Settings → CI/CD → Variables** проекта. Все — *Protected*; те, что чувствительны, ещё и *Masked*.

| Переменная | Назначение | Тип |
|---|---|---|
| `CI_REGISTRY` | домен Container Registry (обычно `registry.<gitlab-host>`) | автоматически |
| `CI_REGISTRY_USER` | логин пуша в registry | автоматически |
| `CI_REGISTRY_PASSWORD` | токен пуша в registry | автоматически |
| `PUBLIC_BASE_DOMAIN` | корневой домен Traefik (`example.com`) | TODO архитектор |
| `TRAEFIK_CERT_RESOLVER` | имя резолвера сертификатов Traefik | TODO архитектор |
| `PROD_HOST` | хост production Docker host | TODO архитектор |
| `PROD_USER` | SSH пользователь на хосте | TODO архитектор |
| `PROD_DEPLOY_PATH` | каталог хранения compose на хосте | TODO архитектор |
| `PROD_SSH_PRIVATE_KEY` | приватный SSH-ключ (masked + protected) | TODO DevOps |
| `SERVICE_MEM_LIMIT` | лимит памяти контейнера (по умолчанию 256m) | опционально |
| `SERVICE_CPUS` | лимит CPU (по умолчанию 0.50) | опционально |

## TODO для ИИ Архитектора и человека

- [ ] Утвердить production Docker host и `PUBLIC_BASE_DOMAIN`, прислать значения для CI/CD variables.
- [ ] Сгенерировать SSH-ключ деплоя и добавить публичную часть в `~/.ssh/authorized_keys` пользователя `PROD_USER` на хосте; приватную — в `PROD_SSH_PRIVATE_KEY` (masked + protected).
- [ ] Согласовать имя сервиса в Traefik (по умолчанию используется `${CI_PROJECT_NAME}` → `transaction-calculator`).
- [ ] Согласовать резолвер сертификатов (`TRAEFIK_CERT_RESOLVER`).
- [ ] Подтвердить, переносим ли содержимое `gitlab-ci.example.yml` в корневой `.gitlab-ci.yml` сразу или после первого test-стенда.
- [ ] Согласовать процедуру отката (откатываемся на предыдущий тэг образа: `CI_COMMIT_SHORT_SHA=<previous>` + `docker compose pull && up -d`).
- [ ] Внести запись о прод-URL в `docs/deployment-profile.md` и `docs/service-catalog-entry.yml` (`environments.prod`).
