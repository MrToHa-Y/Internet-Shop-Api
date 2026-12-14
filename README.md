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
prisma/             schema.prisma, миграции, seed.js
tests/unit/         Jest: сервисы с mock-зависимостями, без базы
tests/integration/  Supertest: HTTP-маршруты на отдельной тестовой базе
scripts/            smoke-test.js — проверка после развёртывания
deploy/linux/       systemd unit, конфиг Nginx, скрипты обновления, отката и ежедневного backup
docs/               схема БД, развёртывание, коллекция запросов, отчёт
.github/workflows/  CI: тесты при каждом push
render.yaml         Render Blueprint (Web Service + Postgres)
```

## Локальный запуск

Нужны Node.js ≥ 22.18 (сгенерированный Prisma Client на TypeScript Node запускает сам) и PostgreSQL.

```bash
npm install
cp .env.example .env          # заполнить DATABASE_URL и JWT_SECRET
npx prisma generate
npm run db:deploy             # применить миграции
npm run db:seed               # категории, товары, admin@example.com и user1@example.com
npm run dev                   # http://localhost:3000 — клиент и API
```

Учётные записи seed для разработки: `admin@example.com` / `AdminExample123!`,
`user1@example.com` / `Example123!`. В production seed создаёт администратора
только с паролем из `SEED_ADMIN_PASSWORD`.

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
Коллекция запросов для REST Client — [`docs/api.http`](docs/api.http).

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

Схема и диаграмма сущностей — [`docs/DATABASE.md`](docs/DATABASE.md).

## Развёртывание

- Render (PaaS): [`docs/DEPLOY_RENDER.md`](docs/DEPLOY_RENDER.md), Blueprint [`render.yaml`](render.yaml).
- Ubuntu Server на бесплатной VM Oracle Cloud (systemd + Nginx), схема и контрольный список обновления: [`docs/DEPLOY_LINUX.md`](docs/DEPLOY_LINUX.md).
- Проверка после любого развёртывания: `npm run smoke -- <адрес>`.

## Отчёт по практике

- Оформленный по МР-1 отчёт: [Word](<docs/Отчет по учебной практике ПМ4.docx>), [PDF](<docs/Отчет по учебной практике ПМ4.pdf>).
- Краткая версия в Markdown: [`docs/REPORT.md`](docs/REPORT.md).
