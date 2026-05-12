# Прод-выкладка

Раннер `int-service-10.0.3.61` одновременно собирает образ и хостит production. Docker daemon у них общий (раннер монтирует `/var/run/docker.sock`), поэтому Container Registry, SSH-доставка и `docker push` не нужны — образ остаётся в локальном кеше хоста и сразу подхватывается compose'ом.

## Файлы

- [docker-compose.yml](docker-compose.yml) — прод-compose. Один сервис `app`, образ `${CI_PROJECT_NAME}:${CI_COMMIT_SHORT_SHA}` (локальный, без префикса registry), подключён в сеть `web` и помечен Traefik labels.
- [gitlab-ci.example.yml](gitlab-ci.example.yml) — старый пример с registry+SSH, оставлен как референс. Текущий `.gitlab-ci.yml` его НЕ использует.

## Как работает деплой

1. `build` (job в `.gitlab-ci.yml` корня) собирает образ напрямую через docker daemon хоста: `docker build -t $CI_PROJECT_NAME:$CI_COMMIT_SHORT_SHA -t $CI_PROJECT_NAME:latest .`
2. `approve_prod` — manual job, защищённое подтверждение владельца релиза.
3. `deploy_prod` — заходит в `deploy/prod/`, поднимает сеть `web` (если её нет), запускает `docker compose up -d`. Compose видит образ в локальном кеше и стартует контейнер.
4. Traefik подхватывает контейнер по labels и публикует под `${CI_PROJECT_NAME}.${PUBLIC_BASE_DOMAIN}`.

## CI/CD variables

В **Settings → CI/CD → Variables** (Protected, для job'ов на `main`):

| Переменная | Назначение | Источник |
|---|---|---|
| `PUBLIC_BASE_DOMAIN` | корневой домен Traefik (`example.com`) | TODO архитектор |
| `TRAEFIK_CERT_RESOLVER` | имя резолвера сертификатов Traefik | TODO архитектор |
| `SERVICE_MEM_LIMIT` | лимит памяти контейнера (по умолчанию 256m) | опционально |
| `SERVICE_CPUS` | лимит CPU (по умолчанию 0.50) | опционально |

Container Registry (`CI_REGISTRY*`), SSH-ключ (`PROD_SSH_PRIVATE_KEY`) и параметры удалённого хоста больше **не требуются**.

## Откат

Образы с предыдущих сборок остаются в локальном docker-кеше с тегом `${CI_PROJECT_NAME}:<sha>`. Чтобы откатиться:

```bash
cd deploy/prod
CI_COMMIT_SHORT_SHA=<previous-sha> docker compose up -d
```

Или через GitLab: запустить старый успешный pipeline → стадия `deploy_prod` → manual.

## TODO

- [ ] Утвердить и задать `PUBLIC_BASE_DOMAIN` и `TRAEFIK_CERT_RESOLVER` в CI/CD variables.
- [ ] Согласовать политику чистки старых образов на хосте раннера (`docker image prune -a --filter until=720h` ежемесячно).
- [ ] Внести запись о прод-URL в `docs/deployment-profile.md` и `docs/service-catalog-entry.yml` (`environments.prod`).
- [ ] Решить судьбу `gitlab-ci.example.yml` (удалить или оставить как ADR).
