# Развёртывание на Render — пошаговая инструкция

Render — облачная платформа (PaaS). Сервер, установку Node.js, HTTPS-сертификат и балансировщик
берёт на себя платформа; от разработчика нужны репозиторий на GitHub, команды сборки и запуска,
переменные окружения и база данных PostgreSQL.

Итог инструкции — два ресурса Render в одном регионе:

| Ресурс | Имя | Что это |
|---|---|---|
| Web Service | `internet-shop-api` | Node.js-приложение: API + клиент, адрес `https://internet-shop-api.onrender.com` (или с суффиксом, если имя занято) |
| Postgres | `internet-shop-db` | управляемая PostgreSQL 17, база `shop_db`, пользователь `shop_user` |

Время: 20–30 минут, из них 5–10 минут — первая сборка.

---

## Содержание

1. [Схема развёртывания](#1-схема-развёртывания)
2. [Что нужно заранее](#2-что-нужно-заранее)
3. [Шаг 1. Репозиторий на GitHub](#шаг-1-репозиторий-на-github)
4. [Шаг 2. Проверка CI в GitHub Actions](#шаг-2-проверка-ci-в-github-actions)
5. [Шаг 3. Аккаунт Render и доступ к GitHub](#шаг-3-аккаунт-render-и-доступ-к-github)
6. [Шаг 4а. Создание через Blueprint (рекомендуется)](#шаг-4а-создание-через-blueprint-рекомендуется)
7. [Шаг 4б. Создание вручную (альтернатива)](#шаг-4б-создание-вручную-альтернатива)
8. [Шаг 5. Наблюдение за первым деплоем](#шаг-5-наблюдение-за-первым-деплоем)
9. [Шаг 6. Проверка опубликованного приложения](#шаг-6-проверка-опубликованного-приложения)
10. [Шаг 7. Обновление приложения](#шаг-7-обновление-приложения)
11. [Шаг 8. Откат](#шаг-8-откат)
12. [Почему настроено именно так](#почему-настроено-именно-так)
13. [Ограничения бесплатного плана](#ограничения-бесплатного-плана)
14. [Частые проблемы](#частые-проблемы)
15. [Контрольный список](#контрольный-список)

---

## 1. Схема развёртывания

```mermaid
flowchart LR
    dev[git push в main] --> gh[GitHub]
    gh --> ci[GitHub Actions: npm ci, prisma generate, migrate, тесты]
    ci -- зелёный статус --> build[Render Build: npm ci && npx prisma generate]
    build --> start[Start: migrate deploy → seed → node backend/server.js]
    start --> hc{GET /health/ready = 200?}
    hc -- да --> live[новая версия принимает трафик]
    hc -- нет --> old[остаётся предыдущая версия]
    user[Браузер] -- HTTPS --> proxy[Прокси Render] --> live
    live -- Internal DATABASE_URL --> db[(Render Postgres 17)]
```

Порядок событий при каждом обновлении:

1. Разработчик делает `git push` в ветку `main`.
2. GitHub Actions запускает тесты (`.github/workflows/ci.yml`).
3. Только если все проверки зелёные, Render скачивает этот commit (`autoDeployTrigger: checksPass`).
4. **Build**: `npm ci && npx prisma generate` — установка зависимостей и генерация Prisma Client.
5. **Start**: `npm run db:deploy` (новые миграции) → `npm run db:seed` (идемпотентное наполнение) → `npm start`.
6. Render опрашивает `GET /health/ready`. Пока ответ не 200, трафик идёт на прежнюю версию.
7. Новая версия получает трафик, старая получает SIGTERM и корректно завершается.

---

## 2. Что нужно заранее

- Аккаунт на [github.com](https://github.com).
- Установленный Git и проект на локальном компьютере (тесты проходят: `npm test`).
- Электронная почта для регистрации на Render. Банковская карта для бесплатного плана **не нужна**.
- Пароль администратора магазина, который будет использоваться в production
  (не `AdminExample123!` из примеров): не короче 8 символов, лучше 16+.

---

## Шаг 1. Репозиторий на GitHub

### 1.1. Проверить, что секреты не попадут в репозиторий

В каталоге проекта:

```bash
git status --short          # пусто — всё закоммичено
git check-ignore .env       # должно вывести: .env  (файл игнорируется)
git ls-files | grep -E "^\.env$"   # должно быть пусто
```

Если `git ls-files` показывает `.env` — файл когда-то закоммитили. Убрать из индекса:
`git rm --cached .env && git commit -m "Удалить .env из репозитория"`, а секреты из него
считать скомпрометированными и сменить.

### 1.2. Создать пустой репозиторий

1. GitHub → кнопка **+** в правом верхнем углу → **New repository**.
2. **Repository name**: `internet-shop-api`.
3. **Visibility**: *Public* (преподаватель увидит код без приглашения) или *Private* (тогда добавить
   преподавателя в **Settings → Collaborators**).
4. **Не** ставить галочки *Add a README*, *.gitignore*, *license* — всё это уже есть в проекте,
   иначе первый push конфликтует.
5. **Create repository**.

### 1.3. Отправить код

GitHub покажет адрес вида `https://github.com/<логин>/internet-shop-api.git`. В каталоге проекта:

```bash
git remote add origin https://github.com/<логин>/internet-shop-api.git
git branch -M main
git push -u origin main
```

При запросе пароля GitHub требует не пароль от аккаунта, а **Personal access token**
(GitHub → Settings → Developer settings → Personal access tokens) или вход через Git Credential
Manager, который откроет браузер.

### 1.4. Подставить логин в документацию

В `README.md` (бейдж CI) и `deploy/linux/*` заменить `USER` на свой логин GitHub, затем:

```bash
git commit -am "Ссылки на репозиторий" && git push
```

---

## Шаг 2. Проверка CI в GitHub Actions

1. Открыть репозиторий → вкладка **Actions**.
2. Появится запуск **Internet Shop CI** для последнего commit с двумя заданиями:
   `Tests (Node.js 22)` и `Tests (Node.js 24)`.
3. Дождаться зелёной галочки (2–4 минуты). Внутри задания видны шаги
   *Install dependencies → Generate Prisma Client → Apply database migrations → Run Jest and Supertest → Check seed script*.
4. Если задание красное — открыть его, развернуть упавший шаг и исправить ошибку до деплоя:
   Render с `checksPass` не будет деплоить commit с упавшими проверками.

---

## Шаг 3. Аккаунт Render и доступ к GitHub

1. Открыть [dashboard.render.com](https://dashboard.render.com) → **Sign up** → **GitHub**
   (удобнее всего: репозитории подключатся сразу).
2. Подтвердить почту, если Render попросит.
3. Render создаст рабочее пространство (workspace) — название можно оставить по умолчанию.
4. Доступ к репозиториям выдаётся при первом создании сервиса: GitHub спросит, к каким
   репозиториям дать доступ приложению Render. Выбрать **Only select repositories →
   internet-shop-api** (принцип минимальных прав).

---

## Шаг 4а. Создание через Blueprint (рекомендуется)

Blueprint — описание инфраструктуры в файле `render.yaml` (Infrastructure as Code).
Render сам создаст базу и сервис с правильными настройками.

### Что описано в `render.yaml`

| Параметр | Значение | Зачем |
|---|---|---|
| `runtime` | `node` | нативная среда Node.js |
| `plan` | `free` | бесплатный план |
| `region` | `frankfurt` | ближайший к Казахстану регион; база в том же регионе |
| `buildCommand` | `npm ci && npx prisma generate` | точные версии из lock-файла + клиент Prisma |
| `startCommand` | `npm run db:deploy && npm run db:seed && npm start` | миграции, seed, запуск |
| `healthCheckPath` | `/health/ready` | проверка процесса и базы |
| `autoDeployTrigger` | `checksPass` | деплой только после зелёного CI |
| `DATABASE_URL` | `fromDatabase: internet-shop-db` | Render подставит внутренний адрес базы |
| `JWT_SECRET` | `generateValue: true` | Render сгенерирует случайный секрет |
| `TRUST_PROXY` | `1` | один прокси Render перед приложением |
| `SEED_ADMIN_*` | `sync: false` | Render спросит значения при создании |

### Пошагово

1. Dashboard → кнопка **+ New** (вверху) → **Blueprint**.
2. **Connect a repository**: выбрать `internet-shop-api`. Если списка нет — **Configure GitHub**
   и выдать Render доступ к репозиторию (шаг 3.4).
3. **Blueprint Name**: `internet-shop`. **Branch**: `main`. **Blueprint Path**: `render.yaml` (по умолчанию).
4. Render покажет план изменений: *Create database internet-shop-db* и *Create web service internet-shop-api*.
5. Заполнить переменные, помеченные как требующие значения:
   - `SEED_ADMIN_EMAIL` — e-mail администратора магазина, например `admin@example.com`;
   - `SEED_ADMIN_PASSWORD` — пароль администратора (из раздела «Что нужно заранее»).
6. **Deploy Blueprint** (или **Apply**).
7. Сначала создаётся база (1–3 минуты, статус *Creating → Available*), затем начинается сборка сервиса.

Переходить к шагу 5.

---

## Шаг 4б. Создание вручную (альтернатива)

Используется, если Blueprint по какой-то причине не подходит. Результат тот же.

### 4б.1. База данных

1. **+ New → Postgres**.
2. Заполнить:

   | Поле | Значение |
   |---|---|
   | Name | `internet-shop-db` |
   | Database | `shop_db` |
   | User | `shop_user` |
   | Region | Frankfurt (EU Central) |
   | PostgreSQL Version | 17 |
   | Plan / Instance Type | Free |

3. **Create Database**, дождаться статуса **Available**.
4. На странице базы в блоке **Connections** скопировать **Internal Database URL**
   (`postgresql://shop_user:...@dpg-...-a/shop_db`). Внешний адрес (*External*) для приложения
   не нужен — он для подключения с локального компьютера.

### 4б.2. Web Service

1. **+ New → Web Service → Git Provider** → выбрать `internet-shop-api`.
2. Основные поля:

   | Поле | Значение |
   |---|---|
   | Name | `internet-shop-api` |
   | Language / Runtime | Node |
   | Branch | `main` |
   | Region | Frankfurt — **тот же, что у базы** |
   | Root Directory | пусто (`package.json` в корне репозитория) |
   | Build Command | `npm ci && npx prisma generate` |
   | Start Command | `npm run db:deploy && npm run db:seed && npm start` |
   | Instance Type | Free |

3. **Environment Variables** → **Add Environment Variable** для каждой строки:

   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `NODE_VERSION` | `22` |
   | `DATABASE_URL` | Internal Database URL из 4б.1 |
   | `JWT_SECRET` | кнопка **Generate** (или `openssl rand -hex 32` локально) |
   | `TRUST_PROXY` | `1` |
   | `LOG_LEVEL` | `info` |
   | `SEED_ADMIN_EMAIL` | e-mail администратора |
   | `SEED_ADMIN_PASSWORD` | пароль администратора |

   `PORT` **не** добавлять: Render передаёт его сам (обычно `10000`), приложение читает `process.env.PORT`.
   `CORS_ORIGIN` не нужен: клиент раздаётся тем же сервисом, это один origin.

4. **Advanced**:
   - **Health Check Path**: `/health/ready`;
   - **Auto-Deploy**: *After CI Checks Pass*.
5. **Deploy Web Service**.

---

## Шаг 5. Наблюдение за первым деплоем

Открыть сервис `internet-shop-api` → вкладка **Logs** (или **Events → In progress → Deploy**).
Ожидаемая последовательность:

**Сборка (Build):**

```
==> Cloning from https://github.com/<логин>/internet-shop-api
==> Using Node.js version 22.x.x via environment variable NODE_VERSION
==> Running build command 'npm ci && npx prisma generate'...
added NNN packages in NNs
✔ Generated Prisma Client (7.10.1) to ./generated/prisma
==> Build successful 🎉
```

**Запуск (Deploy):**

```
==> Running 'npm run db:deploy && npm run db:seed && npm start'
5 migrations found in prisma/migrations
Applying migration `0_init`
...
All migrations have been successfully applied.
Seed admin admin@example.com: created
Seed: accounts without SEED_*_PASSWORD were skipped in production
Seed: 3 categories, 7 products checked
{"level":30, ... "msg":"Application starting", "nodeEnv":"production", "trustProxy":1 ...}
{"level":30, ... "msg":"HTTP server started", "port":10000}
==> Your service is live 🎉
```

Строка `accounts without SEED_*_PASSWORD were skipped` — норма: тестовый покупатель `user1@example.com`
в production без пароля в переменной окружения не создаётся.

При следующих деплоях миграции не повторяются (`No pending migrations to apply`),
а seed пишет `kept` — данные не дублируются.

---

## Шаг 6. Проверка опубликованного приложения

Адрес сервиса указан вверху страницы сервиса, например `https://internet-shop-api.onrender.com`.
Дальше он обозначен `$URL`.

### 6.1. Через curl (Git Bash или Linux)

```bash
URL=https://internet-shop-api.onrender.com

curl $URL/api/health            # {"status":"ok","version":"1.0.0","release":"a1b2c3d",...}
curl $URL/health/ready          # {"status":"ready","checks":{"database":"up"}}
curl $URL/version               # release = первые 7 символов commit на GitHub
curl "$URL/api/products?inStock=true"
curl -i $URL/api/orders         # HTTP/2 401 — без токена доступ закрыт
curl -I $URL/                   # заголовки Helmet: content-security-policy, x-content-type-options...
```

В Windows PowerShell 5.1 (стандартный терминал Windows и VS Code) `curl` — это псевдоним командлета
`Invoke-WebRequest`, а не настоящий curl: ключ `-i` он понимает по-своему и затем спрашивает `Uri`.
Если такое случилось, нажать `Ctrl+C` и писать `curl.exe` (настоящий curl входит в Windows 10/11);
переменная задаётся как `$URL="..."`:

```powershell
$URL="https://internet-shop-api.onrender.com"

curl.exe $URL/api/health
curl.exe -i $URL/api/orders     # HTTP/1.1 401 Unauthorized
curl.exe -I $URL/
```

Если первый запрос «висит» 30–60 секунд — сервис просыпался (см. ограничения бесплатного плана).

### 6.2. Smoke-тесты одним скриптом

Локально, из каталога проекта:

```bash
SMOKE_EMAIL=admin@example.com SMOKE_PASSWORD='пароль администратора' npm run smoke -- $URL
```

В PowerShell:

```powershell
$env:SMOKE_EMAIL="admin@example.com"; $env:SMOKE_PASSWORD="пароль"; npm run smoke -- https://internet-shop-api.onrender.com
```

Ожидаемый итог — 9 строк `PASS` и `All smoke tests passed`.

### 6.3. В браузере

1. Открыть `$URL` — каталог с 7 товарами, фильтры работают.
2. **Регистрация** → создать покупателя → автоматический вход.
3. Добавить товар в корзину → **Корзина → Оформить заказ** → страница **Мои заказы**.
4. **Выйти** → войти администратором → вкладка **Управление**: создать товар, загрузить картинку.

### 6.4. Записать адрес

Вставить адрес в таблицу ссылок в `README.md` и в отчёт, закоммитить и отправить на GitHub.

---

## Шаг 7. Обновление приложения

1. Локально: изменения → `npm test` → `git commit` → `git push`.
2. GitHub → **Actions**: дождаться зелёного CI.
3. Render → **Events**: появится деплой с текстом commit. Если CI упал, Render пропустит commit.
4. После статуса **Live**: `curl $URL/version` — `release` совпадает с новым commit.
5. Повторить smoke-тесты (шаг 6.2).

Ручной деплой без нового commit: **Manual Deploy → Deploy latest commit**.
**Clear build cache & deploy** — если сборка ведёт себя странно после изменения зависимостей.

### Новая миграция базы

1. Локально: изменить `prisma/schema.prisma` → `npx prisma migrate dev --name <описание>`.
2. Закоммитить каталог `prisma/migrations/<дата>_<описание>`.
3. После push Render выполнит её при старте командой `prisma migrate deploy`.
4. Перед миграцией, удаляющей столбцы или таблицы, сделать резервную копию (шаг 8.2).

### Новая переменная окружения

Сервис → **Environment** → **Add Environment Variable** → **Save, rebuild, and deploy**.
Одновременно добавить её в `.env.example` и `render.yaml`.

---

## Шаг 8. Откат

### 8.1. Код

Сервис → **Events** → найти последний успешный деплой → **Rollback** (или **⋯ → Rollback to this deploy**).
Render запустит прежнюю сборку без пересборки. Чтобы новый push не вернул ошибку, исправить код
или выполнить `git revert <commit>` и отправить на GitHub.

### 8.2. База

Бесплатная база не имеет автоматических резервных копий. Ручной снимок с локального компьютера
(нужен клиент PostgreSQL той же или более новой версии):

```bash
pg_dump "<External Database URL>" > render_backup_$(date +%Y%m%d).sql
```

External Database URL — на странице базы, блок **Connections**.

---

## Почему настроено именно так

- **`prisma` в `dependencies`.** При `NODE_ENV=production` команда `npm ci` пропускает
  devDependencies, а CLI Prisma нужен и для `generate` при сборке, и для `migrate deploy` при каждом старте.
- **Миграции в Start Command.** Pre-Deploy Command на бесплатных инстансах недоступна.
  `migrate deploy` применяет только ещё не применённые миграции и безопасна при повторном запуске;
  seed тоже идемпотентен.
- **`/health/ready` как Health Check.** Проверяет не только процесс, но и `SELECT 1` в базе:
  Render не переключит трафик на версию, которая не может подключиться к PostgreSQL.
- **`TRUST_PROXY=1`.** Без него `req.ip` — адрес прокси Render, и лимит попыток входа
  срабатывал бы сразу для всех пользователей. `true` запрещено конфигурацией: тогда клиент мог бы
  подделать `X-Forwarded-For` и обойти лимит.
- **Internal Database URL.** Трафик к базе идёт по внутренней сети Render, не через интернет.
- **Graceful shutdown.** При деплое Render отправляет старой версии SIGTERM; сервер дожидается
  текущих запросов и закрывает соединения с базой.
- **`checksPass`.** Сломанный код не попадёт в production, даже если его отправили в `main`.

---

## Ограничения бесплатного плана

| Ограничение | Последствие | Что делать |
|---|---|---|
| Сервис засыпает после 15 минут без запросов | первый запрос после сна ~1 минуту | перед показом открыть сайт заранее; платный инстанс не засыпает |
| 750 бесплатных часов на workspace в месяц | при исчерпании сервисы приостанавливаются до следующего месяца | не держать много бесплатных сервисов |
| Временная файловая система | загруженные изображения товаров пропадают при каждом деплое и перезапуске; клиент покажет «нет фото» | Persistent Disk (платно) с `UPLOAD_DIR` на нём или S3-совместимое хранилище |
| Бесплатная база удаляется через 30 дней после создания (+14 дней на переход на платный план) | все данные теряются | для сдачи практики достаточно; иначе платный план или новая база + `pg_dump` |
| Нет резервных копий базы | — | ручной `pg_dump` (шаг 8.2) |

---

## Частые проблемы

| Симптом в логах / браузере | Причина | Решение |
|---|---|---|
| `Missing required environment variable: DATABASE_URL` | переменная не задана или база ещё создаётся | **Environment** → проверить; дождаться *Available* у базы |
| `JWT_SECRET must be at least 32 characters` | короткий секрет | сгенерировать новый (кнопка **Generate**) |
| `TRUST_PROXY=true trusts any client` | указано `true` | поставить `1` |
| `prisma: not found` при сборке | `prisma` в devDependencies | в этом проекте уже в `dependencies`; проверить `package.json` |
| `P1001: Can't reach database server` | External URL вместо Internal, или разные регионы | Internal URL, один регион |
| `P3009 migrate found failed migrations` | миграция упала на середине | исправить SQL, затем `npx prisma migrate resolve --rolled-back <имя>` с External URL |
| `Error: ... requires Node.js >=22.18` / ошибки синтаксиса `.ts` | старая версия Node | `NODE_VERSION=22` |
| Деплой висит на *Deploying*, затем *Timed out* | health check не получает 200 | смотреть логи: обычно ошибка подключения к базе |
| Commit не деплоится | CI красный или нет проверок | исправить тесты; или **Manual Deploy** |
| Все получают `429 Too many requests` | не задан `TRUST_PROXY` | `TRUST_PROXY=1` |
| Картинки товаров пропали | временный диск Render | ожидаемо на Free, см. ограничения |
| `403` при входе в **Управление** | вошли покупателем | войти пользователем из `SEED_ADMIN_EMAIL` |

---

## Контрольный список

- [ ] `.env` не в репозитории, код на GitHub, CI зелёный.
- [ ] База `internet-shop-db` — *Available*, регион совпадает с сервисом.
- [ ] Переменные: `NODE_ENV`, `NODE_VERSION`, `DATABASE_URL` (Internal), `JWT_SECRET`, `TRUST_PROXY=1`, `SEED_ADMIN_*`.
- [ ] Health Check Path `/health/ready`, Auto-Deploy *After CI Checks Pass*.
- [ ] В логах: `All migrations have been successfully applied`, `HTTP server started`, статус **Live**.
- [ ] `/api/health` и `/health/ready` → 200, `/version` показывает текущий commit.
- [ ] `/api/orders` без токена → 401.
- [ ] `npm run smoke -- $URL` → `All smoke tests passed`.
- [ ] В браузере пройдены регистрация, заказ, админ-панель.
- [ ] Адрес записан в README и отчёт.
