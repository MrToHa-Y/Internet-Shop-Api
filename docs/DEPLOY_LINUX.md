# Развёртывание на Ubuntu Server (VPS) — самый простой бесплатный способ

Приложение разворачивается на бесплатной виртуальной машине **Google Cloud Compute Engine
(e2-micro, Ubuntu 24.04 LTS)**. Node.js-процессом управляет **systemd**, снаружи запросы
принимает **Nginx** (reverse proxy), данные хранятся в локальной **PostgreSQL** — как требует ТЗ.
Готовые файлы конфигурации лежат в [`deploy/linux`](../deploy/linux):

| Файл | Куда копируется на сервере |
|---|---|
| `internet-shop.service` | `/etc/systemd/system/internet-shop.service` |
| `nginx-internet-shop.conf` | `/etc/nginx/sites-available/internet-shop` |
| `internet-shop.env.example` | `/etc/internet-shop.env` (заполняется секретами) |
| `update.sh`, `rollback.sh` | запускаются из каталога проекта |

Время: 40–60 минут. Все команды на сервере вставляются в окно SSH в браузере (шаг 3) —
ничего, кроме браузера, ставить на свой компьютер не нужно.

Команды шагов 4–11, `update.sh` и `rollback.sh` проверены на Ubuntu 24.04 LTS (Node.js 22,
PostgreSQL 16, Nginx 1.24, systemd) в контейнере. Шаги 1–3 выполняются в веб-консоли Google Cloud;
названия кнопок в ней могут немного отличаться от приведённых.

Обозначения: `SERVER_IP` — внешний IP-адрес виртуальной машины (шаг 2); строки, начинающиеся
с `#`, — комментарии, вводить их не нужно.

---

## Содержание

1. [Почему Google Cloud](#почему-google-cloud)
2. [Схема развёртывания](#схема-развёртывания)
3. [Шаг 1. Аккаунт Google Cloud](#шаг-1-аккаунт-google-cloud)
4. [Шаг 2. Виртуальная машина](#шаг-2-виртуальная-машина)
5. [Шаг 3. Подключение по SSH из браузера](#шаг-3-подключение-по-ssh-из-браузера)
6. [Шаг 4. Обновление системы и swap](#шаг-4-обновление-системы-и-swap)
7. [Шаг 5. Node.js 22 LTS](#шаг-5-nodejs-22-lts)
8. [Шаг 6. PostgreSQL](#шаг-6-postgresql)
9. [Шаг 7. Пользователь приложения и код](#шаг-7-пользователь-приложения-и-код)
10. [Шаг 8. Переменные окружения](#шаг-8-переменные-окружения)
11. [Шаг 9. Зависимости, миграции, seed](#шаг-9-зависимости-миграции-seed)
12. [Шаг 10. Служба systemd](#шаг-10-служба-systemd)
13. [Шаг 11. Nginx](#шаг-11-nginx)
14. [Шаг 12. Проверка и smoke-тесты](#шаг-12-проверка-и-smoke-тесты)
15. [Обновление приложения и контрольный список](#обновление-приложения-и-контрольный-список)
16. [Откат](#откат)
17. [Диагностика](#диагностика)
18. [Итоговый контрольный список](#итоговый-контрольный-список)
19. [Если нет банковской карты: Azure for Students](#если-нет-банковской-карты-azure-for-students)

---

## Почему Google Cloud

Сравнивались три бесплатных варианта:

| | Google Cloud e2-micro | Oracle Cloud Always Free | Azure for Students |
|---|---|---|---|
| Срок | бессрочно (Free Tier) + пробные $300 на 90 дней | бессрочно | $100 на 12 месяцев, продлевается, пока вы студент |
| Карта | нужна (только для проверки) | нужна | **не нужна**, нужна учебная почта |
| Ресурсы | 2 vCPU (доли), 1 GB RAM, 30 GB диск | ARM, до 2 OCPU / 12 GB RAM | B1s: 1 vCPU, 1 GB RAM |
| SSH | **кнопка в браузере**, ключи не нужны | только по ключу | только по ключу (.pem) |
| Firewall | галочка «Allow HTTP» при создании | Security List + iptables в образе | галочка порта 80 при создании |
| Подводные камни | выбрать правильный тип диска (шаг 2) | частая ошибка «Out of capacity», процессор ARM | принимают не каждую учебную почту |

Google Cloud выбран как самый быстрый: меньше всего ручной настройки, обычный процессор x86
(как в CI и на Render), SSH прямо из браузера. Без карты — раздел
[Azure for Students](#если-нет-банковской-карты-azure-for-students): отличаются только шаги 1–3.

---

## Схема развёртывания

```mermaid
flowchart LR
    client[Браузер / curl] -- ":80" --> fw[Firewall Google Cloud<br/>открыты 22 и 80]
    fw --> nginx[Nginx<br/>reverse proxy<br/>лимит тела 6 MB]
    nginx -- "http://127.0.0.1:3000<br/>X-Forwarded-For, X-Request-Id" --> node[systemd: internet-shop.service<br/>User=shop, Node.js 22<br/>backend/server.js]
    node -- "127.0.0.1:5432" --> pg[(PostgreSQL<br/>shop_db, роль shop_user)]
    node --> files[/var/www/internet-shop/storage<br/>изображения товаров/]
    env[/etc/internet-shop.env<br/>root:shop 640/] -. EnvironmentFile .-> node
    node -. stdout JSON .-> journal[journald<br/>journalctl -u internet-shop]
```

Снаружи доступны только порты 22 (SSH) и 80 (Nginx). Node слушает `127.0.0.1:3000`,
PostgreSQL — `127.0.0.1:5432`: обойти прокси или подключиться к базе из интернета нельзя.

| Компонент | Расположение | Владелец |
|---|---|---|
| Код приложения | `/var/www/internet-shop` | `shop` |
| Секреты | `/etc/internet-shop.env` | `root:shop`, права `640` |
| Служба | `/etc/systemd/system/internet-shop.service` | `root` |
| Сайт Nginx | `/etc/nginx/sites-available/internet-shop` | `root` |
| Изображения товаров | `/var/www/internet-shop/storage/product-images` | `shop` |
| Резервные копии БД (делает `update.sh`) | `/var/backups/internet-shop` | `root`, права `700` |
| Логи приложения | `journalctl -u internet-shop` | — |
| Логи Nginx | `/var/log/nginx/internet-shop.access.log`, `.error.log` | — |

| Пользователь | Назначение |
|---|---|
| ваш логин Google (создаётся автоматически) | администратор: входит по SSH из браузера, выполняет `sudo` без пароля |
| `shop` | системный, без пароля и входа; от него работает приложение |
| `postgres` | суперпользователь PostgreSQL, только для администрирования |
| `shop_user` | роль PostgreSQL приложения, владелец базы `shop_db` |

---

## Шаг 1. Аккаунт Google Cloud

1. Открыть <https://cloud.google.com/free> → **Get started for free** (войти Google-аккаунтом).
2. Страна, согласие с условиями, банковская карта. Карта нужна для проверки личности:
   в пробный период деньги **не списываются**, даже если пробный кредит закончится, —
   для платного режима аккаунт нужно отдельно перевести кнопкой **Activate full account**.
3. После регистрации откроется консоль <https://console.cloud.google.com> с проектом
   `My First Project` — его и использовать.

### 1.1. Оповещение о расходах (рекомендуется)

**Billing → Budgets & alerts → Create budget**: имя `internet-shop`, сумма `1` USD, оповещения
на 50 %, 90 % и 100 % → **Finish**. Если из-за ошибки в настройках что-то начнёт стоить денег,
придёт письмо. Бюджет ничего не блокирует — только предупреждает.

### 1.2. Что будет через 90 дней

Пробный период длится 90 дней. Чтобы сервер работал дольше, нужно нажать
**Activate full account**: e2-micro из шага 2 остаётся бесплатной и после этого (Free Tier),
если не создавать других ресурсов. Если не активировать — машина остановится, денег не спишут.
Для сдачи практики 90 дней обычно достаточно.

---

## Шаг 2. Виртуальная машина

Бесплатно (Free Tier) только такая конфигурация — каждое поле важно:

| Параметр | Значение | Почему |
|---|---|---|
| Регион | `us-central1` (Iowa), `us-west1` (Oregon) или `us-east1` (South Carolina) | Free Tier только в этих трёх |
| Тип машины | **e2-micro** | единственный бесплатный тип |
| ОС | **Ubuntu 24.04 LTS** (x86/64), не «Minimal» и не «Ubuntu Pro» | Pro — платный образ |
| Тип диска | **Standard persistent disk** | по умолчанию стоит Balanced — он **платный** |
| Размер диска | 30 GB | бесплатный лимит — 30 GB |
| Firewall | Allow HTTP traffic | открывает порт 80 |

### 2.1. Включить Compute Engine

Меню ☰ → **Compute Engine → VM instances**. При первом открытии нажать **Enable** у
Compute Engine API и подождать 1–2 минуты.

### 2.2. Создание

**Create instance**, затем по разделам слева:

1. **Machine configuration**
   - **Name**: `internet-shop`
   - **Region**: `us-central1 (Iowa)`, **Zone**: любая
   - **General purpose → E2**, **Machine type**: `e2-micro (2 vCPU, 1 core, 1 GB memory)`
2. **OS and storage** → **Change**
   - **Operating system**: `Ubuntu`
   - **Version**: `Ubuntu 24.04 LTS` (архитектура x86/64)
   - **Boot disk type**: `Standard persistent disk`
   - **Size (GB)**: `30`
   - **Select**
3. **Data protection**: **No backups** (снимки дисков платные).
4. **Networking** → **Firewall**: отметить **Allow HTTP traffic** (и **Allow HTTPS traffic**,
   если позже будет домен).
5. **Observability**: снять галочку установки **Ops Agent**, если она стоит (агент занимает
   память, которой на e2-micro и так 1 GB).
6. **Create**.

Справа консоль показывает оценку стоимости (несколько долларов в месяц) — скидка Free Tier в этой оценке
не учитывается, это нормально.

### 2.3. Внешний IP-адрес

Через минуту в списке **VM instances** у машины появится зелёная галочка и **External IP**,
например `34.122.10.20` — это и есть `SERVER_IP`.

Внешний адрес временный (ephemeral): он сохраняется при перезагрузке (`sudo reboot`), но может
смениться, если машину **остановить** кнопкой Stop в консоли. Поэтому машину не останавливать;
если адрес всё же сменился — записать новый в README и отчёт.

---

## Шаг 3. Подключение по SSH из браузера

В списке **VM instances** в строке `internet-shop` нажать **SSH**. Откроется окно с терминалом
(при первом входе — **Authorize**). Google сам создаёт пользователя с вашим логином и SSH-ключ.

Проверка:

```bash
whoami          # ваш логин Google, например ivan_petrov
sudo whoami     # root — sudo работает без пароля
lsb_release -d  # Ubuntu 24.04.x LTS
```

Вставка команд в окно: `Ctrl+V` (или правая кнопка мыши). Длинные блоки можно вставлять
целиком — команды выполнятся по очереди.

Безопасность SSH уже настроена Google: вход только по ключу, вход под `root` и по паролю
запрещён. Firewall на уровне Google Cloud пропускает только порты 22 и 80 (443 — если отмечен),
поэтому включать UFW на самой машине не нужно.

---

## Шаг 4. Обновление системы и swap

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git ca-certificates
sudo timedatectl set-timezone Asia/Almaty
```

Если появилось окно «Which services should be restarted?» — нажать `Enter`.

Swap обязателен: на 1 GB памяти `npm ci` и `prisma generate` завершаются ошибкой `Killed`.
Файл подкачки на 2 GB:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h                           # строка Swap: 2.0Gi
```

---

## Шаг 5. Node.js 22 LTS

В стандартных репозиториях Ubuntu Node.js устаревший, поэтому используется репозиторий NodeSource:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource_setup.sh
sudo bash /tmp/nodesource_setup.sh
sudo apt install -y nodejs
node --version                    # v22.18.0 или новее — обязательно ≥ 22.18
which node                        # /usr/bin/node — этот путь указан в ExecStart службы
```

Версия ≥ 22.18 нужна потому, что сгенерированный Prisma Client написан на TypeScript, и Node.js
запускает его сам (type stripping).

---

## Шаг 6. PostgreSQL

### 6.1. Установка

```bash
sudo apt install -y postgresql
psql --version                    # 16.x в Ubuntu 24.04 — подходит
sudo ss -tlnp | grep 5432         # 127.0.0.1:5432 — слушает только локально
```

### 6.2. Роль и база приложения

Сгенерировать пароль (без спецсимволов — его не придётся экранировать в `DATABASE_URL`)
и сохранить, например, в блокноте на своём компьютере — он понадобится на шаге 8:

```bash
openssl rand -hex 16
```

Создать роль и базу (подставить пароль вместо `ВСТАВИТЬ_ПАРОЛЬ`):

```bash
sudo -u postgres psql -c "CREATE ROLE shop_user LOGIN PASSWORD 'ВСТАВИТЬ_ПАРОЛЬ';"
sudo -u postgres psql -c "CREATE DATABASE shop_db OWNER shop_user ENCODING 'UTF8';"
```

`shop_user` — владелец базы: может создавать таблицы при миграциях, но не является
суперпользователем и не имеет доступа к другим базам.

### 6.3. Проверить подключение

```bash
psql "postgresql://shop_user:ВСТАВИТЬ_ПАРОЛЬ@127.0.0.1:5432/shop_db" -c "SELECT current_user;"
```

Должно вывести `shop_user`. Ошибка `password authentication failed` — неверный пароль.

---

## Шаг 7. Пользователь приложения и код

```bash
sudo adduser --system --group --home /home/shop --shell /usr/sbin/nologin shop
sudo mkdir -p /var/www/internet-shop
sudo chown shop:shop /var/www/internet-shop
sudo -u shop -H git clone https://github.com/MrToHa-Y/internet-shop-api.git /var/www/internet-shop
ls /var/www/internet-shop          # backend frontend prisma deploy package.json ...
```

У `shop` нет пароля и интерактивного входа: если злоумышленник получит контроль над процессом
Node.js, у него будут только права `shop`, а не `root`.

Репозиторий должен быть публичным. Если он приватный, на GitHub: **Settings → General →
Danger Zone → Change visibility → Public** (секретов в репозитории нет — `.env` не коммитится).

---

## Шаг 8. Переменные окружения

Секреты хранятся вне каталога с кодом — в `/etc/internet-shop.env`.

```bash
sudo cp /var/www/internet-shop/deploy/linux/internet-shop.env.example /etc/internet-shop.env
openssl rand -hex 32              # это будет JWT_SECRET — скопировать
sudo nano /etc/internet-shop.env
```

В редакторе `nano` заменить значения (стрелки — перемещение, `Ctrl+O` `Enter` — сохранить,
`Ctrl+X` — выйти):

| Переменная | Значение | Комментарий |
|---|---|---|
| `DATABASE_URL` | `postgresql://shop_user:ПАРОЛЬ@127.0.0.1:5432/shop_db?schema=public` | пароль из шага 6.2 |
| `JWT_SECRET` | результат `openssl rand -hex 32` | не короче 32 символов |
| `SEED_ADMIN_EMAIL` | e-mail администратора | логин для админ-панели |
| `SEED_ADMIN_PASSWORD` | надёжный пароль администратора | после шага 9 строку можно удалить |

Остальное уже заполнено правильно: `NODE_ENV=production`, `HOST=127.0.0.1` (приложение доступно
только через Nginx), `PORT=3000`, `TRUST_PROXY=loopback` (доверять `X-Forwarded-For` только
от Nginx), `CORS_ORIGIN` пустой (клиент на том же адресе).

Ограничить доступ к файлу:

```bash
sudo chown root:shop /etc/internet-shop.env
sudo chmod 640 /etc/internet-shop.env
ls -l /etc/internet-shop.env      # -rw-r----- 1 root shop ...
```

---

## Шаг 9. Зависимости, миграции, seed

Вспомогательная функция: выполнить команду от `shop` в каталоге проекта с переменными из
env-файла (действует до закрытия окна SSH; после переподключения ввести заново).

```bash
run_as_shop() { sudo -u shop -H bash -c "cd /var/www/internet-shop && set -a && source /etc/internet-shop.env && set +a && $1"; }
```

```bash
run_as_shop "npm ci --omit=dev"          # 2–4 минуты на e2-micro
run_as_shop "npx prisma generate"        # ✔ Generated Prisma Client
run_as_shop "npx prisma migrate deploy"  # All migrations have been successfully applied.
run_as_shop "npm run db:seed"            # Seed admin ...: created; Seed: 3 categories, 7 products checked
```

`npm ci` завершился словом `Killed` — не включён swap (шаг 4).

---

## Шаг 10. Служба systemd

systemd запускает приложение при загрузке сервера, перезапускает при падении и собирает логи.

```bash
# Метка версии для GET /version (дальше её обновляют update.sh и rollback.sh)
echo "APP_VERSION=$(sudo -u shop -H git -C /var/www/internet-shop rev-parse --short HEAD)" | sudo tee /etc/internet-shop.release

sudo cp /var/www/internet-shop/deploy/linux/internet-shop.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now internet-shop
systemctl status internet-shop --no-pager      # Active: active (running)
curl http://127.0.0.1:3000/health/ready         # {"status":"ready","checks":{"database":"up"}}
```

Если статус `activating (auto-restart)` — смотреть причину: `journalctl -u internet-shop -n 30 --no-pager`
(обычно ошибка в `/etc/internet-shop.env`, см. [Диагностика](#диагностика)).

Что задано в unit-файле:

| Директива | Значение | Зачем |
|---|---|---|
| `User`, `Group` | `shop` | процесс без прав root |
| `WorkingDirectory` | `/var/www/internet-shop` | относительные пути (`storage/`) от корня проекта |
| `EnvironmentFile` | `/etc/internet-shop.env` | переменные окружения |
| `EnvironmentFile=-` | `/etc/internet-shop.release` | `APP_VERSION=<commit>` для `GET /version` |
| `ExecStart` | `/usr/bin/node .../backend/server.js` | команда запуска |
| `Restart=on-failure`, `RestartSec=5` | | перезапуск через 5 с после падения |
| `KillSignal=SIGTERM`, `TimeoutStopSec=20` | | время на корректное завершение |
| `NoNewPrivileges`, `PrivateTmp`, `ProtectHome` | | изоляция процесса |
| `ProtectSystem=strict` + `ReadWritePaths=.../storage` | | запись разрешена только в каталог изображений |

Проверка автоперезапуска (для отчёта):

```bash
sudo systemctl kill -s SIGKILL internet-shop   # имитация падения
sleep 6 && systemctl status internet-shop --no-pager   # снова active (running), новый PID
```

---

## Шаг 11. Nginx

```bash
sudo apt install -y nginx
sudo cp /var/www/internet-shop/deploy/linux/nginx-internet-shop.conf /etc/nginx/sites-available/internet-shop
sudo ln -s /etc/nginx/sites-available/internet-shop /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default   # убрать страницу «Welcome to nginx»
sudo nginx -t                                  # syntax is ok / test is successful
sudo systemctl reload nginx
curl http://127.0.0.1/api/health               # {"status":"ok",...} — уже через Nginx
```

Что делает конфигурация:

- принимает запросы на порт 80 для любого имени хоста (`server_name _`);
- передаёт их на `http://127.0.0.1:3000`;
- добавляет заголовки `X-Forwarded-For`, `X-Forwarded-Proto` (реальный IP и протокол клиента)
  и `X-Request-Id` (общий идентификатор запроса в логах Nginx и приложения);
- `client_max_body_size 6m` — пропускает изображения до 5 MB, точный лимит проверяет приложение.

HTTPS для сдачи не обязателен: сайт работает по `http://SERVER_IP`. Если появится домен —
A-запись на `SERVER_IP`, затем `sudo apt install -y certbot python3-certbot-nginx` и
`sudo certbot --nginx -d ваш.домен` (и галочка Allow HTTPS traffic у машины).

---

## Шаг 12. Проверка и smoke-тесты

### 12.1. В браузере

Открыть `http://SERVER_IP` (именно `http://`) — каталог магазина. Проверить: регистрацию,
корзину и заказ, вход администратором из шага 8, добавление товара с изображением.
На VPS изображения сохраняются между перезапусками, в отличие от Render Free.

### 12.2. Smoke-тесты с сервера

```bash
cd /var/www/internet-shop
sudo -u shop node scripts/smoke-test.js http://127.0.0.1      # All smoke tests passed
```

### 12.3. Smoke-тесты со своего компьютера (Windows PowerShell, из каталога проекта)

```powershell
npm run smoke -- http://SERVER_IP
$env:SMOKE_EMAIL="email администратора"; $env:SMOKE_PASSWORD="пароль администратора"; npm run smoke -- http://SERVER_IP
curl.exe --max-time 5 http://SERVER_IP:3000/api/health    # timeout — порт 3000 снаружи закрыт, так и должно быть
```

Ожидаемо: все строки `PASS` и `All smoke tests passed`. Проверяются `/health/live`,
`/api/health/ready`, `/version`, каталог, 404 для несуществующего товара, 401 без токена,
а с учётными данными — вход, `/auth/me` и `/orders/my`.

Адрес `http://SERVER_IP` записать в `README.md` и в отчёт.

---

## Обновление приложения и контрольный список

После `git push` новых изменений на GitHub — в SSH-окне сервера:

```bash
cd /var/www/internet-shop
sudo bash deploy/linux/update.sh          # или: sudo bash deploy/linux/update.sh main
```

Скрипт выполняет по порядку и останавливается на первой ошибке (`set -euo pipefail`):

1. проверяет, что служба работает, запоминает текущий commit;
2. делает `pg_dump` базы в `/var/backups/internet-shop`;
3. `git pull --ff-only` — без merge-коммитов на сервере;
4. `npm ci --omit=dev`, `npx prisma generate`, `npx prisma migrate deploy`;
5. если в репозитории изменился `internet-shop.service` — копирует его и выполняет `daemon-reload`;
   записывает новый commit в `/etc/internet-shop.release`; `systemctl restart internet-shop`;
6. health-проверки напрямую (`:3000`) и через Nginx, проверка, что `/version` показывает новый commit;
7. smoke-тесты через Nginx;
8. выводит последние логи и команду отката.

### Контрольный список обновления

**До обновления**
- [ ] CI в GitHub Actions для нужного commit зелёный.
- [ ] Прочитаны новые миграции в `prisma/migrations`: нет удаления столбцов и таблиц с данными.
- [ ] Новые переменные окружения из `.env.example` добавлены в `/etc/internet-shop.env`.
- [ ] Записан текущий commit: `git -C /var/www/internet-shop rev-parse --short HEAD`.
- [ ] Сделан backup базы (`update.sh` делает его сам).

**Обновление**
- [ ] `git pull --ff-only` — без merge-коммитов на сервере.
- [ ] `npm ci --omit=dev` — точные версии из `package-lock.json`.
- [ ] `npx prisma generate`.
- [ ] `npx prisma migrate deploy` — только `deploy`, никогда `migrate dev` / `reset` на сервере.
- [ ] `sudo systemctl restart internet-shop`.

**Проверка (smoke tests)**
- [ ] `systemctl is-active internet-shop` → `active`.
- [ ] `curl -f http://127.0.0.1:3000/health/live` → 200.
- [ ] `curl -f http://127.0.0.1/health/ready` → 200 (через Nginx, база доступна).
- [ ] `curl http://127.0.0.1/version` → новый commit.
- [ ] `node scripts/smoke-test.js http://127.0.0.1` → `All smoke tests passed`.
- [ ] В браузере: каталог открывается, вход работает, заказ оформляется.
- [ ] `journalctl -u internet-shop -n 50` — нет записей уровня `error`/`fatal`.

**Если проверка не прошла — откат** (следующий раздел).

---

## Откат

### Только код

```bash
cd /var/www/internet-shop
sudo bash deploy/linux/rollback.sh <commit>   # commit выводит update.sh в конце
```

Скрипт переключает репозиторий на указанный commit, переустанавливает зависимости,
перезапускает службу и прогоняет health-проверку и smoke-тесты. Вернуться на ветку после
исправления: `sudo -u shop -H git -C /var/www/internet-shop switch main`.

### Код и база (если новая миграция испортила данные)

```bash
sudo systemctl stop internet-shop
sudo -u postgres psql -c "DROP DATABASE shop_db;"
sudo -u postgres psql -c "CREATE DATABASE shop_db OWNER shop_user ENCODING 'UTF8';"
sudo ls /var/backups/internet-shop            # выбрать файл, сделанный update.sh
sudo bash -c "cd / && sudo -u postgres psql -q shop_db < /var/backups/internet-shop/<файл>.sql"
sudo bash deploy/linux/rollback.sh <commit>
```

---

## Диагностика

```bash
systemctl status internet-shop --no-pager
journalctl -u internet-shop -f                     # логи в реальном времени (Ctrl+C — выход)
journalctl -u internet-shop -p err --since today   # только ошибки за сегодня
journalctl -u internet-shop | grep <requestId>     # конкретный запрос по requestId из ответа
sudo ss -tlnp | grep -E ':80|:3000|:5432'          # какие процессы слушают порты
sudo tail -f /var/log/nginx/internet-shop.error.log
free -h                                            # память и swap
```

| Симптом | Причина | Что делать |
|---|---|---|
| `http://SERVER_IP` не открывается (timeout) | не отмечено Allow HTTP traffic | VM instances → `internet-shop` → **Edit** → Networking → отметить → **Save** |
| браузер сам переходит на `https://` и не открывает | в адресе набран `https` | открыть явно `http://SERVER_IP` |
| `502 Bad Gateway` | служба не запущена или упала | `systemctl status`, `journalctl -u internet-shop -n 50` |
| служба в цикле перезапусков, `Missing required environment variable` | не заполнен `/etc/internet-shop.env` | исправить файл, `sudo systemctl restart internet-shop` |
| `JWT_SECRET must be at least 32 characters` | короткий секрет | `openssl rand -hex 32` |
| `/health/ready` → 503 | неверный `DATABASE_URL` | проверка из шага 6.3 |
| `P1000 Authentication failed` при миграции | неверный пароль `shop_user` | `sudo -u postgres psql -c "ALTER ROLE shop_user PASSWORD '...';"` и env-файл |
| `npm ci` завершается `Killed` | нехватка памяти | swap из шага 4 (`free -h`) |
| `EACCES` при загрузке изображения | у `shop` нет прав на `storage` | `sudo chown -R shop:shop /var/www/internet-shop/storage` |
| все клиенты получают 429 | `TRUST_PROXY` не `loopback` | исправить env-файл, перезапустить |
| `git pull` → `Not possible to fast-forward` | история на GitHub переписана (force push) | `sudo -u shop -H git -C /var/www/internet-shop fetch origin && sudo -u shop -H git -C /var/www/internet-shop reset --hard origin/main`, затем `update.sh` |
| `fatal: detected dubious ownership` | git запущен не от `shop` | выполнять git через `sudo -u shop -H` |
| сменился внешний IP | машину останавливали кнопкой Stop | новый адрес — в README и отчёт |
| пришло письмо о бюджете | создан платный ресурс | **Billing → Reports**, группировка по SKU: найти и удалить лишнее |

---

## Итоговый контрольный список

- [ ] Машина e2-micro в `us-central1` / `us-west1` / `us-east1`, диск Standard 30 GB, бюджет-оповещение создано.
- [ ] Firewall Google Cloud: разрешён HTTP; swap 2 GB включён.
- [ ] Node.js ≥ 22.18, PostgreSQL слушает только `127.0.0.1`.
- [ ] Роль `shop_user` — владелец `shop_db`, не суперпользователь.
- [ ] Код в `/var/www/internet-shop`, владелец `shop`.
- [ ] `/etc/internet-shop.env`: `root:shop`, `640`, `HOST=127.0.0.1`, `TRUST_PROXY=loopback`.
- [ ] Миграции применены, seed выполнен.
- [ ] `internet-shop.service` — `enabled`, `active (running)`, перезапускается после `SIGKILL`.
- [ ] `nginx -t` без ошибок, стандартный сайт отключён, порт 3000 снаружи недоступен.
- [ ] `npm run smoke -- http://SERVER_IP` → `All smoke tests passed`.
- [ ] `update.sh` выполнен хотя бы раз (скриншот вывода — для отчёта).
- [ ] Адрес сервера записан в README и отчёт.

---

## Если нет банковской карты: Azure for Students

Отличаются только шаги 1–3; с шага 4 всё одинаково (пользователь — `azureuser` вместо логина Google).

1. <https://azure.microsoft.com/free/students> → **Start free** → войти и подтвердить статус
   студента учебной почтой. Карта не нужна; принимают не каждую почту колледжа — проверяется
   только попыткой.
2. Портал <https://portal.azure.com> → **Virtual machines → Create → Azure virtual machine**:
   - **Resource group**: Create new → `internet-shop`;
   - **Virtual machine name**: `internet-shop`;
   - **Region**: любой, который разрешён подпиской (если ошибка политики — выбрать другой);
   - **Image**: `Ubuntu Server 24.04 LTS - x64 Gen2`;
   - **Size**: `Standard_B1s` (1 vCPU, 1 GiB);
   - **Authentication type**: SSH public key, **Username** `azureuser`,
     **Key pair name** `internet-shop-key`;
   - **Public inbound ports**: Allow selected ports → **HTTP (80)** и **SSH (22)**;
   - вкладка **Disks**: **OS disk type** `Standard SSD`;
   - **Review + create → Create → Download private key and create resource**
     (файл `internet-shop-key.pem` скачивается один раз — сохранить).
3. Подключение из PowerShell (IP — на странице машины, **Public IP address**):

   ```powershell
   cd $env:USERPROFILE\Downloads
   icacls internet-shop-key.pem /inheritance:r /grant:r "$($env:USERNAME):R"   # иначе ssh откажется: UNPROTECTED PRIVATE KEY FILE
   ssh -i internet-shop-key.pem azureuser@SERVER_IP
   ```

Расход: B1s, диск и публичный IP списываются с кредита $100 (часть услуг для студентов бесплатна
12 месяцев); остаток кредита — в портале Azure, раздел **Education** (поиск вверху). Когда сервер
больше не нужен — удалить группу ресурсов `internet-shop` целиком.
