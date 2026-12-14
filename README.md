# Internet Shop API

REST API интернет-магазина компьютерной техники с клиентским приложением.
Учебная практика ПМ4 «Разработка браузерных приложений», ТОО «Колледж Хекслет».

![CI](https://github.com/MrToHa-Y/internet-shop-api/actions/workflows/ci.yml/badge.svg)

| | Адрес |
|---|---|
| Приложение на Render | <https://internet-shop-api-kcfq.onrender.com> |
| API на Linux-сервере (Oracle Cloud, Ubuntu 24.04, systemd, Nginx) | <http://92.6.20.197> |

## Возможности

- **Каталог**: фильтры по названию, категории, цене и наличию; карточка товара с изображением.
- **Покупатель**: регистрация, вход по JWT, корзина, оформление заказа, история своих заказов.
- **Администратор**: создание, изменение и удаление товаров и категорий, загрузка изображений, просмотр всех заказов.
- **Безопасность**: Helmet, CORS по списку origin, rate limit (отдельно для входа и регистрации),
  argon2id для паролей, проверка загружаемых файлов по сигнатуре, серверные имена файлов,
  параметризованные запросы Prisma, пароли и хеши не попадают в ответы API.
- **Эксплуатация**: проверка конфигурации при старте, структурные JSON-логи с `requestId`,
  `GET /api/health` и readiness-проверка PostgreSQL, корректное завершение по SIGTERM.

## Стек

Node.js 22 LTS и выше · Express 5 · PostgreSQL 17/18 · Prisma ORM 7 · JWT · argon2 · Pino ·
Jest + Supertest · GitHub Actions · Render · Ubuntu + systemd + Nginx.
Клиент — HTML/CSS/JavaScript без сборки (ES-модули), раздаётся самим API.

## Структура проекта

```
backend/
  app.js            Express-приложение (без listen) — его импортируют тесты
  server.js         запуск HTTP-сервера и graceful shutdown
  config/           env.js (проверка переменных), logger, prisma, cors, storage
  routes/           маршруты: URL → middleware → контроллер
  controllers/      разбор запроса и HTTP-ответ, без бизнес-логики
  services/         бизнес-логика; фабрики с внедрением зависимостей, index.js собирает их
  middleware/       auth, валидация, загрузка файлов, rate limit, requestId, ошибки
  validators/       правила express-validator
frontend/           клиентское приложение (страницы в pages/)
prisma/             schema.prisma, миграции, seed.js, seed-images/ (фото товаров для seed)
tests/unit/         Jest: сервисы с mock-зависимостями, без базы
tests/integration/  Supertest: HTTP-маршруты на отдельной тестовой базе
scripts/            smoke-test.js — проверка после развёртывания
deploy/linux/       systemd unit, конфиг Nginx, скрипты обновления, отката и ежедневного backup
.github/workflows/  CI: тесты при каждом push
render.yaml         Render Blueprint (Web Service + Postgres)
api.http            коллекция запросов для REST Client
```

## Локальный запуск

Нужны Node.js ≥ 22.18 (сгенерированный Prisma Client на TypeScript Node запускает сам) и PostgreSQL.

```bash
npm install
cp .env.example .env          # заполнить DATABASE_URL и JWT_SECRET
npx prisma generate
npm run db:deploy             # применить миграции
npm run db:seed               # категории, товары с фото, admin@example.com и user1@example.com
npm run dev                   # http://localhost:3000 — клиент и API
```

Учётные записи seed для разработки: `admin@example.com` / `AdminExample123!`,
`user1@example.com` / `Example123!`. В production seed создаёт администратора
только с паролем из `SEED_ADMIN_PASSWORD`. Seed повторно запускать безопасно: он не дублирует данные,
не меняет пароли и не трогает фото, загруженные администратором, а пропавшие файлы фото из
`prisma/seed-images` копирует заново (на Render диск временный).

## Переменные окружения

Полный список с комментариями — в [`.env.example`](.env.example). Файл `.env` в репозиторий не попадает.

| Переменная | Обязательна | Назначение |
|---|---|---|
| `DATABASE_URL` | да | строка подключения PostgreSQL |
| `JWT_SECRET` | да | ключ подписи JWT, не короче 32 символов |
| `NODE_ENV` | нет | `development` / `test` / `production` |
| `HOST`, `PORT` | нет | адрес прослушивания (по умолчанию `0.0.0.0:3000`) |
| `JWT_EXPIRES_IN`, `JWT_ISSUER`, `JWT_AUDIENCE` | нет | срок жизни и параметры токена (`15m`) |
| `CORS_ORIGIN` | нет | сторонние origin через запятую; встроенному клиенту не нужен |
| `TRUST_PROXY` | нет | число прокси (Render: `1`) или `loopback` (Nginx на том же сервере) |
| `API_RATE_LIMIT`, `LOGIN_RATE_LIMIT`, `REGISTER_RATE_LIMIT` | нет | лимиты запросов (300 / 10 / 5) |
| `LOG_LEVEL` | нет | уровень логов Pino (`info`) |
| `UPLOAD_DIR` | нет | каталог изображений (`storage/product-images`) |
| `APP_VERSION` | нет | метка релиза для `GET /version` |

При отсутствии обязательной переменной приложение не стартует и пишет понятную ошибку (fail fast).

## Тесты

```bash
cp .env.test.example .env.test   # отдельная база, имя обязано содержать "test"
npm run db:test:prepare          # миграции в тестовую базу
npm test                         # все тесты
npm run test:unit                # только unit (база не нужна)
npm run test:integration         # только Supertest
```

- **35 unit-тестов** (`tests/unit`): сервисы товаров, заказов, категорий, аутентификации и токенов;
  Prisma и argon2 заменены `jest.fn()`.
- **52 интеграционных теста** (`tests/integration`): реальные HTTP-запросы через Supertest к `app.js`
  и тестовой базе; проверяются коды 200, 201, 400, 401, 403, 404, 409, 413, 429, заголовки Helmet и CORS.

В CI (GitHub Actions) тесты идут на Node.js 22 и 24 с временной PostgreSQL 17 при каждом push.

## Маршруты API

Ошибки возвращаются в едином формате `{ "error": "...", "details"?: [...], "requestId": "..." }`;
тот же `requestId` есть в заголовке `X-Request-Id` и в логах сервера.
Коллекция запросов для REST Client — [`api.http`](api.http).

Доступ: **все** — без токена, **user** — любой вошедший (`Authorization: Bearer <token>`), **admin** — роль admin.

### Служебные

| Метод | URL | Доступ | Ответы |
|---|---|---|---|
| GET | `/api/health`, `/health/live` | все | 200 — процесс жив, версия |
| GET | `/api/health/ready`, `/health/ready` | все | 200 — PostgreSQL доступна, 503 — нет |
| GET | `/version`, `/api/version` | все | 200 — имя, версия, метка релиза |
| GET | `/api` | все | 200 — список ресурсов |

### Аутентификация

| Метод | URL | Доступ | Тело | Ответы |
|---|---|---|---|---|
| POST | `/api/auth/register` | все, 5 в час с адреса | `{ name, email, password }` | 201 `{ user }`, 400, 409, 429 |
| POST | `/api/auth/login` | все, 10 неудачных за 15 мин | `{ email, password }` | 200 `{ user, accessToken }`, 400, 401, 429 |
| GET | `/api/auth/me` | user | — | 200 `{ user }`, 401 |

### Товары

| Метод | URL | Доступ | Описание | Ответы |
|---|---|---|---|---|
| GET | `/api/products` | все | фильтры `search`, `category`, `inStock`, `minPrice`, `maxPrice` | 200, 400 |
| GET | `/api/products/:id` | все | товар с категорией | 200, 400, 404 |
| POST | `/api/products` | admin | `{ name, price, categoryId, description?, inStock? }` | 201, 400, 401, 403 |
| PATCH | `/api/products/:id` | admin | любые из полей выше | 200, 400, 401, 403, 404 |
| DELETE | `/api/products/:id` | admin | удаление (нельзя, если товар есть в заказах) | 200, 404, 409 |
| POST | `/api/products/:id/image` | admin | `multipart/form-data`, поле `image`: JPEG/PNG до 5 MB | 201, 400, 404, 413 |
| GET | `/api/products/:id/image` | все | файл изображения | 200, 404 |
| DELETE | `/api/products/:id/image` | admin | удалить изображение | 200, 404 |

### Категории

| Метод | URL | Доступ | Описание | Ответы |
|---|---|---|---|---|
| GET | `/api/categories` | все | список | 200 |
| GET | `/api/categories/:id` | все | одна категория | 200, 400, 404 |
| POST | `/api/categories` | admin | `{ name }`, имя уникально без учёта регистра | 201, 400, 409 |
| PATCH | `/api/categories/:id` | admin | `{ name }` | 200, 400, 404, 409 |
| DELETE | `/api/categories/:id` | admin | нельзя, если в категории есть товары | 200, 404, 409 |

### Заказы

| Метод | URL | Доступ | Описание | Ответы |
|---|---|---|---|---|
| POST | `/api/orders` | user | `{ items: [{ productId, quantity }] }`, цены берутся из базы | 201, 400, 401 |
| GET | `/api/orders/my` | user | свои заказы с суммой | 200, 401 |
| GET | `/api/orders/my/:id` | user | свой заказ (чужой — 404) | 200, 404 |
| GET | `/api/orders` | admin | все заказы, фильтр `productId` | 200, 401, 403, 404 |
| GET | `/api/orders/:id` | admin | заказ с покупателем | 200, 404 |
| GET | `/api/orders/:id/items` | admin | позиции заказа | 200, 404 |

## База данных

PostgreSQL, доступ только через Prisma ORM (параметризованные запросы). Схема — [`prisma/schema.prisma`](prisma/schema.prisma),
история изменений — [`prisma/migrations`](prisma/migrations); в production миграции применяет только `npx prisma migrate deploy`.

```mermaid
erDiagram
    users ||--o{ orders : "оформляет"
    users ||--o| user_profiles : "имеет"
    orders ||--|{ order_items : "содержит"
    products ||--o{ order_items : "входит в"
    categories ||--o{ products : "включает"

    users {
        int id PK
        varchar(100) name
        varchar(150) email UK
        text password_hash "argon2id"
        text role "user | admin"
    }

    user_profiles {
        int user_id PK, FK
        varchar(30) phone
        varchar(250) address
    }

    categories {
        int id PK
        varchar(100) name UK
        text slug UK
    }

    products {
        int id PK
        varchar(150) name
        int price "CHECK > 0"
        text description
        boolean in_stock
        int category_id FK
        text image_name "имя, созданное сервером"
        text image_mime "image/jpeg | image/png"
        int image_size "до 5 MB"
    }

    orders {
        int id PK
        int user_id FK
        varchar(30) status "new"
        timestamptz created_at
    }

    order_items {
        int order_id PK, FK
        int product_id PK, FK
        int quantity "CHECK > 0"
        int price "цена на момент заказа"
    }
```

| Таблица | Назначение | Ключи и ограничения |
|---|---|---|
| `users` | покупатели и администраторы | `email` уникален; хранится только хеш пароля |
| `user_profiles` | контактные данные (1:1 с `users`) | PK = FK `user_id` |
| `categories` | категории каталога | `name` и `slug` уникальны |
| `products` | товары | FK `category_id`; `price > 0`; поля изображения заполнены все вместе или пусты (CHECK) |
| `orders` | заказы | FK `user_id`; `created_at` по умолчанию — время создания |
| `order_items` | позиции заказа | составной PK (`order_id`, `product_id`); цена фиксируется при оформлении |

Цена в позиции заказа копируется при оформлении, поэтому изменение цены не меняет старые заказы.
Внешние ключи без каскадного удаления: товар из заказа и категорию с товарами удалить нельзя (409).
Деньги хранятся целыми числами (тенге).

## Развёртывание на Render

Конфигурация — [`render.yaml`](render.yaml) (Blueprint): Web Service на Node.js 22 и Render Postgres в регионе Frankfurt.

1. Render Dashboard → **New → Blueprint** → репозиторий → ввести `SEED_ADMIN_EMAIL` и `SEED_ADMIN_PASSWORD`.
2. Build: `npm ci && npx prisma generate`; Start: `npm run db:deploy && npm run db:seed && npm start`.
3. `JWT_SECRET` генерирует Render, `DATABASE_URL` подставляется из базы, `TRUST_PROXY=1`.
4. Новая версия собирается после push в `main` только при зелёном CI (`autoDeployTrigger: checksPass`) и получает
   трафик, когда `GET /health/ready` отвечает 200.

Ограничения бесплатного плана: сервис засыпает после 15 минут без запросов (первый запрос — до минуты),
бесплатная база удаляется через 30 дней, загруженные файлы пропадают при перезапуске (фото seed восстанавливаются).

## Развёртывание на Linux-сервере (Ubuntu, systemd, Nginx)

Сервер: бесплатная VM Oracle Cloud (Always Free, VM.Standard.E2.1.Micro, 1 GB RAM + swap 2 GB), Ubuntu 24.04,
Node.js 22, PostgreSQL 16, Nginx 1.24. Файлы конфигурации — в [`deploy/linux`](deploy/linux).

### Схема

```mermaid
flowchart LR
    client[Браузер / curl] -- ":80" --> sl[Security List Oracle<br/>открыты 22 и 80]
    sl --> ipt[iptables сервера<br/>открыты 22 и 80]
    ipt --> nginx[Nginx<br/>reverse proxy]
    nginx -- "127.0.0.1:3000" --> node[systemd: internet-shop.service<br/>User=shop, Node.js 22]
    node -- "127.0.0.1:5432" --> pg[(PostgreSQL<br/>shop_db)]
    node --> files[/storage/product-images/]
    env[/etc/internet-shop.env<br/>root:shop 640/] -. EnvironmentFile .-> node
    node -. JSON-логи .-> journal[journald]
    cron[cron 03:30<br/>backup.sh] -. pg_dump .-> pg
```

Снаружи открыты только порты 22 и 80; Node.js и PostgreSQL слушают только `127.0.0.1`.

| Файл | Назначение | Место на сервере |
|---|---|---|
| `internet-shop.service` | unit systemd: автозапуск, перезапуск при сбое, пользователь `shop` | `/etc/systemd/system/` |
| `nginx-internet-shop.conf` | reverse proxy на `127.0.0.1:3000`, `X-Forwarded-For`, `X-Request-Id`, тело до 6 MB | `/etc/nginx/sites-available/internet-shop` |
| `internet-shop.env.example` | образец секретов (`DATABASE_URL`, `JWT_SECRET`, `HOST=127.0.0.1`, `TRUST_PROXY=loopback`) | `/etc/internet-shop.env`, права `640` |
| `update.sh` | выпуск обновления с backup, проверками и smoke-тестами | запускается из `/var/www/internet-shop` |
| `rollback.sh` | откат кода на указанный commit | запускается из `/var/www/internet-shop` |
| `backup.sh` | ежедневный `pg_dump`, хранение 14 дней | `/usr/local/sbin/internet-shop-backup`, `/etc/cron.d/` |

Первичная установка кратко: swap 2 GB → Node.js 22 (NodeSource), `postgresql`, `nginx` → роль `shop_user` и база
`shop_db` → системный пользователь `shop` и `git clone` в `/var/www/internet-shop` → `/etc/internet-shop.env` →
`npm ci --omit=dev`, `npx prisma generate`, `npm run db:deploy`, `npm run db:seed` → unit systemd → сайт Nginx →
открыть порт 80 в Security List и в iptables (`netfilter-persistent save`).

### Обновление

```bash
cd /var/www/internet-shop
sudo bash deploy/linux/update.sh
```

Скрипт останавливается на первой ошибке: проверяет службу и запоминает commit → `pg_dump` в `/var/backups/internet-shop` →
`git pull --ff-only` → `npm ci --omit=dev`, `prisma generate`, `prisma migrate deploy` → перезапуск службы и ожидание
готовности до 60 с → `/health/live`, `/health/ready` (через Nginx), `/version` с новым commit → smoke-тесты → команда отката.

### Контрольный список обновления и проверки API

**До обновления**
- [ ] CI в GitHub Actions для выпускаемого commit зелёный.
- [ ] Новые миграции просмотрены: нет удаления столбцов и таблиц с данными.
- [ ] Новые переменные из `.env.example` добавлены в `/etc/internet-shop.env`.
- [ ] Записан текущий commit, сделан backup базы (`update.sh` делает это сам).

**Обновление**
- [ ] `git pull --ff-only`, `npm ci --omit=dev`, `npx prisma generate`.
- [ ] `npx prisma migrate deploy` — только `deploy`, никогда `migrate dev` / `reset` на сервере.
- [ ] `sudo systemctl restart internet-shop`.

**Проверка**
- [ ] `systemctl is-active internet-shop` → `active`.
- [ ] `curl -f http://127.0.0.1:3000/health/live` → 200.
- [ ] `curl -f http://127.0.0.1/health/ready` → 200 (через Nginx, база доступна).
- [ ] `curl http://127.0.0.1/version` → новый commit.
- [ ] `npm run smoke -- http://127.0.0.1` → `All smoke tests passed`.
- [ ] В браузере: каталог, вход, оформление заказа.
- [ ] `journalctl -u internet-shop -n 50` — нет записей `error` / `fatal`.

### Откат

```bash
sudo bash deploy/linux/rollback.sh <commit>   # commit выводит update.sh в конце
```

Если новая миграция испортила данные: остановить службу, пересоздать `shop_db`, загрузить backup из
`/var/backups/internet-shop` через `psql`, затем `rollback.sh`.

### Проверка после любого развёртывания

```bash
npm run smoke -- https://internet-shop-api-kcfq.onrender.com
npm run smoke -- http://92.6.20.197
```
