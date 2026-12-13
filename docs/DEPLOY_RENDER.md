# Развёртывание на Render

Render — PaaS: сервер, Node.js, HTTPS и балансировщик настраивает платформа, от нас нужны
команды сборки и запуска, переменные окружения и база данных.

## Схема

```mermaid
flowchart LR
    dev[git push в main] --> gh[GitHub]
    gh --> ci[GitHub Actions: npm ci, prisma generate, тесты]
    ci -- зелёный статус --> build[Render Build: npm ci && npx prisma generate]
    build --> start[Start: migrate deploy → seed → node backend/server.js]
    start --> hc{GET /health/ready = 200?}
    hc -- да --> live[новая версия принимает трафик]
    hc -- нет --> old[остаётся предыдущая версия]
    user[Браузер] -- HTTPS --> proxy[Render proxy] --> live
    live -- DATABASE_URL --> db[(Render Postgres 17)]
```

## Вариант 1. Blueprint (`render.yaml`)

1. Отправить репозиторий на GitHub.
2. Render Dashboard → **New → Blueprint** → выбрать репозиторий → Render прочитает `render.yaml`.
3. Заполнить значения с `sync: false`: `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (пароль администратора магазина).
4. **Apply**. Будут созданы база `internet-shop-db` и Web Service `internet-shop-api` в одном регионе (Frankfurt);
   `DATABASE_URL` подставится из Internal URL базы, `JWT_SECRET` Render сгенерирует сам.

## Вариант 2. Вручную

**PostgreSQL**: New → Postgres, имя `internet-shop-db`, PostgreSQL 17, регион Frankfurt, план Free.
Скопировать **Internal Database URL** (сервисы внутри одного региона ходят во внутреннюю сеть).

**Web Service**: New → Web Service → репозиторий, ветка `main`.

| Поле | Значение |
|---|---|
| Runtime | Node |
| Build Command | `npm ci && npx prisma generate` |
| Start Command | `npm run db:deploy && npm run db:seed && npm start` |
| Health Check Path | `/health/ready` |
| Auto-Deploy | After CI Checks Pass |

**Environment**:

| Переменная | Значение |
|---|---|
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `22` |
| `DATABASE_URL` | Internal Database URL |
| `JWT_SECRET` | случайная строка ≥ 32 символов (кнопка *Generate*) |
| `TRUST_PROXY` | `1` — перед приложением ровно один прокси Render |
| `LOG_LEVEL` | `info` |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | учётная запись администратора |

`PORT` задавать не нужно: Render передаёт его сам, приложение читает `process.env.PORT`.
`CORS_ORIGIN` не нужен — клиент раздаётся тем же сервисом (один origin).

## Почему так

- **`prisma` в `dependencies`**: при `NODE_ENV=production` `npm ci` не ставит devDependencies,
  а CLI Prisma нужен и для `generate`, и для `migrate deploy` при каждом старте.
- **Миграции в Start Command**: Pre-Deploy Command на бесплатном плане недоступна. `migrate deploy`
  применяет только новые миграции и безопасен при повторном запуске; seed тоже идемпотентен.
- **Health check `/health/ready`** проверяет и процесс, и `SELECT 1` в базе: Render не переключит
  трафик на версию, которая не может подключиться к PostgreSQL.
- **`TRUST_PROXY=1`**: иначе `req.ip` — адрес прокси Render, и rate limit на вход и регистрацию
  считал бы всех пользователей одним клиентом.
- **Graceful shutdown**: при новом деплое Render шлёт SIGTERM, сервер дожидается текущих запросов
  и закрывает пул соединений Prisma.

## Ограничения бесплатного плана

- Сервис засыпает после 15 минут без запросов; первый запрос после этого идёт 30–60 секунд.
- Файловая система временная: **загруженные изображения товаров пропадают при каждом деплое
  и перезапуске**. Для production нужен Persistent Disk (платный план) с `UPLOAD_DIR` на нём
  или объектное хранилище (S3-совместимое).
- Бесплатная база Render удаляется через 30 дней после создания, бэкапов нет.

## Проверка после деплоя

```bash
curl https://internet-shop-api.onrender.com/api/health
curl https://internet-shop-api.onrender.com/health/ready
curl https://internet-shop-api.onrender.com/version     # release = первые 7 символов commit
SMOKE_EMAIL=admin@example.com SMOKE_PASSWORD=... npm run smoke -- https://internet-shop-api.onrender.com
```

В Render → **Logs** видны JSON-логи Pino; по `requestId` из ответа с ошибкой находится нужная запись.
Откат: **Events → выбрать прошлый успешный деплой → Rollback**.
