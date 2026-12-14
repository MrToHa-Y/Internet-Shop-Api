# Развёртывание на Ubuntu Server (VPS) — бесплатно в Oracle Cloud

Приложение работает на бесплатной виртуальной машине **Oracle Cloud Infrastructure
(Always Free, VM.Standard.E2.1.Micro, Ubuntu 24.04 LTS)**. Node.js-процессом управляет **systemd**,
снаружи запросы принимает **Nginx** (reverse proxy), данные хранятся в локальной **PostgreSQL** —
как требует ТЗ. Готовые файлы конфигурации лежат в [`deploy/linux`](../deploy/linux):

| Файл | Куда копируется на сервере |
|---|---|
| `internet-shop.service` | `/etc/systemd/system/internet-shop.service` |
| `nginx-internet-shop.conf` | `/etc/nginx/sites-available/internet-shop` |
| `internet-shop.env.example` | `/etc/internet-shop.env` (заполняется секретами) |
| `update.sh`, `rollback.sh` | запускаются из каталога проекта |

Время: около часа. Вся инструкция выполнена 14.12.2026 на реальном сервере в регионе
Germany Central (Frankfurt): Ubuntu 24.04.5, Node.js 22.24, PostgreSQL 16.16, Nginx 1.24.
Названия кнопок в консоли Oracle могут со временем немного меняться.

Обозначения: `SERVER_IP` — публичный IP-адрес машины (шаг 4); строки, начинающиеся с `#`, —
комментарии, вводить их не нужно.

---

## Содержание

1. [Почему Oracle Cloud](#почему-oracle-cloud)
2. [Схема развёртывания](#схема-развёртывания)
3. [Шаг 1. Аккаунт Oracle Cloud](#шаг-1-аккаунт-oracle-cloud)
4. [Шаг 2. SSH-ключ](#шаг-2-ssh-ключ)
5. [Шаг 3. Виртуальная машина](#шаг-3-виртуальная-машина)
6. [Шаг 4. Публичный IP и порт 80](#шаг-4-публичный-ip-и-порт-80)
7. [Шаг 5. Подключение, swap, firewall сервера](#шаг-5-подключение-swap-firewall-сервера)
8. [Шаг 6. Node.js 22 LTS, PostgreSQL, Nginx](#шаг-6-nodejs-22-lts-postgresql-nginx)
9. [Шаг 7. База данных](#шаг-7-база-данных)
10. [Шаг 8. Пользователь приложения и код](#шаг-8-пользователь-приложения-и-код)
11. [Шаг 9. Переменные окружения](#шаг-9-переменные-окружения)
12. [Шаг 10. Зависимости, миграции, seed](#шаг-10-зависимости-миграции-seed)
13. [Шаг 11. Служба systemd](#шаг-11-служба-systemd)
14. [Шаг 12. Nginx](#шаг-12-nginx)
15. [Шаг 13. Проверка и smoke-тесты](#шаг-13-проверка-и-smoke-тесты)
16. [Обновление приложения и контрольный список](#обновление-приложения-и-контрольный-список)
17. [Откат](#откат)
18. [Диагностика](#диагностика)
19. [Итоговый контрольный список](#итоговый-контрольный-список)
20. [Если нет банковской карты: Azure for Students](#если-нет-банковской-карты-azure-for-students)

---

## Почему Oracle Cloud

Сравнивались три бесплатных варианта:

| | Oracle Cloud Always Free | Google Cloud e2-micro | Azure for Students |
|---|---|---|---|
| Срок | **бессрочно** (+ пробные $300 на 30 дней) | бессрочно после 90-дневного пробного периода | $100 на 12 месяцев, продлевается, пока вы студент |
| Карта | нужна при регистрации, но к аккаунту Free Tier **не привязывается** | нужна, аккаунт становится платным | **не нужна**, нужна учебная почта |
| Может ли прийти счёт | **нет**, пока аккаунт не переведён в Pay As You Go | да, если выйти за бесплатный лимит | нет, кредит просто закончится |
| Ресурсы | x86: 1 OCPU, 1 GB RAM, диск до 200 GB | 2 vCPU (доли), 1 GB RAM, 30 GB | 1 vCPU, 1 GB RAM |
| Подводные камни | порт 80 открывается в двух местах (шаги 4–5); простаивающие машины Oracle может останавливать | платный тип диска по умолчанию | принимают не каждую учебную почту |

Oracle выбран, потому что бесплатен бессрочно и счёт выставить не может: в аккаунте
Free Tier создаются только ресурсы с пометкой **Always Free-eligible**.

---

## Схема развёртывания

```mermaid
flowchart LR
    client[Браузер / curl] -- ":80" --> sl[Security List Oracle<br/>открыты 22 и 80]
    sl --> ipt[iptables сервера<br/>открыты 22 и 80]
    ipt --> nginx[Nginx<br/>reverse proxy<br/>лимит тела 6 MB]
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
| `ubuntu` | администратор: входит по SSH-ключу, выполняет `sudo` без пароля |
| `shop` | системный, без пароля и входа; от него работает приложение |
| `postgres` | суперпользователь PostgreSQL, только для администрирования |
| `shop_user` | роль PostgreSQL приложения, владелец базы `shop_db` |

---

## Шаг 1. Аккаунт Oracle Cloud

1. <https://signup.cloud.oracle.com> → страна, имя, e-mail, подтверждение почты.
2. **Cloud Account Name** (имя tenancy) — латиница и цифры; его спрашивают при каждом входе,
   сменить нельзя.
3. **Home Region** — выбирается один раз навсегда. Казахстана в списке нет; ближайший крупный —
   **Germany Central (Frankfurt)**.
4. Телефон и банковская карта — только для проверки личности (временная блокировка около $1,
   затем возврат). Предоплаченные и виртуальные карты обычно не принимают.
5. Создание аккаунта занимает 5–15 минут; страницу в это время не обновлять, форму повторно
   не отправлять. Затем вход на <https://cloud.oracle.com>.

Проверка, что деньги списаться не могут: меню ☰ → **Billing & Cost Management → Upgrade and
Manage Payment**. Должно быть **Plan type: Free Tier** и сообщение «Add a payment method to
upgrade a subscription plan». Кнопку **Upgrade** не нажимать.

---

## Шаг 2. SSH-ключ

На своём компьютере (PowerShell или Git Bash) создать отдельный ключ для сервера:

```bash
ssh-keygen -t ed25519 -C "internet-shop-oracle" -f ~/.ssh/internet_shop_oracle
# Passphrase: можно оставить пустой (Enter, Enter)
cat ~/.ssh/internet_shop_oracle.pub      # публичный ключ — понадобится на шаге 3
```

Файл `internet_shop_oracle` без `.pub` — **закрытый ключ**: никому не передавать и не коммитить.

---

## Шаг 3. Виртуальная машина

Меню ☰ → **Compute → Instances → Create instance**. Мастер из четырёх шагов:

1. **Basic information**
   - **Name**: `internet-shop`
   - **Placement**: availability domain, в котором доступна форма `VM.Standard.E2.1.Micro`
     (консоль пишет это в жёлтом предупреждении; во Франкфурте — AD-1);
   - **Image** → **Change image** → **Ubuntu** → `Canonical Ubuntu 24.04` (не Minimal) → **Select image**;
   - **Shape**: `VM.Standard.E2.1.Micro` с пометкой **Always Free-eligible** (1 OCPU, 1 GB) —
     если стоит другая, **Change shape → Specialty and previous generation → VM.Standard.E2.1.Micro**.
     ARM-форму `VM.Standard.A1.Flex` не выбирать: часто ошибка «Out of capacity».
2. **Security** — без изменений.
3. **Networking**
   - **Create new virtual cloud network**, **Create new public subnet** (имена по умолчанию);
   - переключатель **Automatically assign public IPv4 address** при создании новой сети может
     быть недоступен — IP назначается на шаге 4;
   - **Add SSH keys → Paste public key** → вставить строку из `internet_shop_oracle.pub`.
4. **Storage** — без изменений (загрузочный диск ~47 GB входит в бесплатные 200 GB).

**Create**. Через 1–2 минуты статус меняется с **Provisioning** на **Running**.

---

## Шаг 4. Публичный IP и порт 80

### 4.1. Публичный IP

Страница машины → вкладка **Networking** → в таблице VNIC щёлкнуть `internet-shop` (Primary VNIC) →
вкладка **IP administration** → у строки `10.0.0.x (Primary IP)` меню **⋯ → Edit** →
**Public IP type: Ephemeral public IP** → **Update**.

В колонке **Public IP address** появится адрес, например `92.6.20.197` — это `SERVER_IP`.
Адрес сохраняется при перезагрузке и остановке машины; меняется только при её удалении.

### 4.2. Порт 80 в Security List

Страница машины → **Networking** → ссылка на подсеть `subnet-...` → вкладка **Security** →
`Default Security List for vcn-...` → вкладка **Security rules** → **Add Ingress Rules**:

| Поле | Значение |
|---|---|
| Source Type | CIDR |
| Source CIDR | `0.0.0.0/0` |
| IP Protocol | TCP |
| Destination Port Range | `80` |
| Description | `HTTP for Nginx` |

**Add Ingress Rules**. Правило для порта 22 (SSH) Oracle создаёт сам.

---

## Шаг 5. Подключение, swap, firewall сервера

### 5.1. Подключение

С своего компьютера (пользователь в образе Ubuntu от Oracle — `ubuntu`):

```bash
ssh -i ~/.ssh/internet_shop_oracle ubuntu@SERVER_IP
# Are you sure you want to continue connecting (yes/no)? yes
```

Дальше все команды выполняются на сервере. `sudo` работает без пароля; вход по паролю и под
`root` в образе Oracle уже запрещён.

### 5.2. Swap и часовой пояс

Swap обязателен: на 1 GB памяти `npm ci` и `prisma generate` могут завершиться ошибкой `Killed`.

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h                           # строка Swap: 2.0Gi
sudo timedatectl set-timezone Asia/Almaty
```

### 5.3. Порт 80 в iptables сервера

В образах Ubuntu от Oracle включён собственный firewall на iptables: разрешён только SSH, всё
остальное отклоняется правилом `REJECT`. Правило для порта 80 вставляется **перед** ним:

```bash
sudo iptables -L INPUT -n --line-numbers     # найти номер строки с REJECT (обычно 5)
sudo iptables -I INPUT 5 -p tcp -m state --state NEW --dport 80 -j ACCEPT
sudo netfilter-persistent save               # сохранить, чтобы правило пережило перезагрузку
sudo iptables -L INPUT -n --line-numbers     # 5: tcp dpt:80 ACCEPT, 6: REJECT
```

UFW не включать: он конфликтует с правилами Oracle.

---

## Шаг 6. Node.js 22 LTS, PostgreSQL, Nginx

```bash
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
sudo -E apt-get update
sudo -E apt-get -y upgrade
sudo -E apt-get install -y curl git ca-certificates

# Node.js 22 из репозитория NodeSource (в Ubuntu версия устаревшая)
curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource_setup.sh
sudo -E bash /tmp/nodesource_setup.sh
sudo -E apt-get install -y nodejs postgresql nginx

node --version                    # v22.18.0 или новее — обязательно ≥ 22.18
which node                        # /usr/bin/node — этот путь указан в ExecStart службы
psql --version                    # 16.x
sudo ss -tlnp | grep 5432         # 127.0.0.1:5432 — PostgreSQL слушает только локально
```

`NEEDRESTART_MODE=a` убирает интерактивное окно «Which services should be restarted?».
Версия Node.js ≥ 22.18 нужна потому, что сгенерированный Prisma Client написан на TypeScript,
и Node.js запускает его сам (type stripping).

Проверка с своего компьютера: `curl.exe -I http://SERVER_IP` → `200 OK` и `Server: nginx`.
Если timeout — не выполнен шаг 4.2 или 5.3.

## Шаг 7. База данных

### 7.1. Роль и база приложения

Сгенерировать пароль (без спецсимволов — его не придётся экранировать в `DATABASE_URL`)
и сохранить, например, в блокноте на своём компьютере — он понадобится на шаге 9:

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

### 7.2. Проверить подключение

```bash
psql "postgresql://shop_user:ВСТАВИТЬ_ПАРОЛЬ@127.0.0.1:5432/shop_db" -c "SELECT current_user;"
```

Должно вывести `shop_user`. Ошибка `password authentication failed` — неверный пароль.

---

## Шаг 8. Пользователь приложения и код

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

## Шаг 9. Переменные окружения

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
| `DATABASE_URL` | `postgresql://shop_user:ПАРОЛЬ@127.0.0.1:5432/shop_db?schema=public` | пароль из шага 7.1 |
| `JWT_SECRET` | результат `openssl rand -hex 32` | не короче 32 символов |
| `SEED_ADMIN_EMAIL` | e-mail администратора | логин для админ-панели |
| `SEED_ADMIN_PASSWORD` | надёжный пароль администратора | после шага 10 строку можно удалить |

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

## Шаг 10. Зависимости, миграции, seed

Вспомогательная функция: выполнить команду от `shop` в каталоге проекта с переменными из
env-файла (действует до закрытия окна SSH; после переподключения ввести заново).

```bash
run_as_shop() { sudo -u shop -H bash -c "cd /var/www/internet-shop && set -a && source /etc/internet-shop.env && set +a && $1"; }
```

```bash
run_as_shop "npm ci --omit=dev"          # 2–4 минуты на E2.1.Micro
run_as_shop "npx prisma generate"        # ✔ Generated Prisma Client
run_as_shop "npx prisma migrate deploy"  # All migrations have been successfully applied.
run_as_shop "npm run db:seed"            # Seed admin ...: created; Seed: 3 categories, 7 products checked
```

`npm ci` завершился словом `Killed` — не включён swap (шаг 5.2).

---

## Шаг 11. Служба systemd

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

## Шаг 12. Nginx

```bash
sudo cp /var/www/internet-shop/deploy/linux/nginx-internet-shop.conf /etc/nginx/sites-available/internet-shop
sudo ln -sf /etc/nginx/sites-available/internet-shop /etc/nginx/sites-enabled/internet-shop
sudo rm -f /etc/nginx/sites-enabled/default   # убрать страницу «Welcome to nginx»
sudo nginx -t                                  # syntax is ok / test is successful
sudo systemctl reload nginx
sleep 2                                        # старые процессы Nginx завершаются не мгновенно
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
`sudo certbot --nginx -d ваш.домен`; порт 443 открыть так же, как 80 (шаги 4.2 и 5.3).

---

## Шаг 13. Проверка и smoke-тесты

### 13.1. В браузере

Открыть `http://SERVER_IP` (именно `http://`) — каталог магазина. Проверить: регистрацию,
корзину и заказ, вход администратором из шага 9, добавление товара с изображением.
На VPS изображения сохраняются между перезапусками, в отличие от Render Free.

### 13.2. Smoke-тесты с сервера

```bash
cd /var/www/internet-shop
sudo -u shop node scripts/smoke-test.js http://127.0.0.1      # All smoke tests passed
```

### 13.3. Smoke-тесты со своего компьютера (Windows PowerShell, из каталога проекта)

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
| `http://SERVER_IP` не открывается (timeout) | порт 80 закрыт в Security List или в iptables | шаги 4.2 и 5.3; `sudo iptables -L INPUT -n --line-numbers` — правило dpt:80 должно стоять выше REJECT |
| после перезагрузки сайт снова недоступен | правило iptables не сохранено | `sudo netfilter-persistent save` |
| браузер сам переходит на `https://` и не открывает | в адресе набран `https` | открыть явно `http://SERVER_IP` |
| `502 Bad Gateway` | служба не запущена или упала | `systemctl status`, `journalctl -u internet-shop -n 50` |
| служба в цикле перезапусков, `Missing required environment variable` | не заполнен `/etc/internet-shop.env` | исправить файл, `sudo systemctl restart internet-shop` |
| `JWT_SECRET must be at least 32 characters` | короткий секрет | `openssl rand -hex 32` |
| `/health/ready` → 503 | неверный `DATABASE_URL` | проверка из шага 7.2 |
| `P1000 Authentication failed` при миграции | неверный пароль `shop_user` | `sudo -u postgres psql -c "ALTER ROLE shop_user PASSWORD '...';"` и env-файл |
| `npm ci` завершается `Killed` | нехватка памяти | swap из шага 5.2 (`free -h`) |
| `EACCES` при загрузке изображения | у `shop` нет прав на `storage` | `sudo chown -R shop:shop /var/www/internet-shop/storage` |
| все клиенты получают 429 | `TRUST_PROXY` не `loopback` | исправить env-файл, перезапустить |
| `git pull` → `Not possible to fast-forward` | история на GitHub переписана (force push) | `sudo -u shop -H git -C /var/www/internet-shop fetch origin && sudo -u shop -H git -C /var/www/internet-shop reset --hard origin/main`, затем `update.sh` |
| `fatal: detected dubious ownership` | git запущен не от `shop` | выполнять git через `sudo -u shop -H` |
| `curl http://127.0.0.1/...` сразу после `reload nginx` → 404 | ещё отвечают старые процессы Nginx | повторить через 2–3 секунды |
| письмо Oracle «idle instance» / машина остановлена | Always Free-машину с низкой нагрузкой 7 дней Oracle может остановить | Compute → Instances → `internet-shop` → **Start**; данные и IP сохраняются |
| `Permission denied (publickey)` | не тот ключ или пользователь | `ssh -i ~/.ssh/internet_shop_oracle ubuntu@SERVER_IP` |

---

## Итоговый контрольный список

- [ ] Аккаунт Oracle: Plan type Free Tier, способ оплаты не привязан; машина `VM.Standard.E2.1.Micro` (Always Free-eligible).
- [ ] Порт 80 открыт в Security List и в iptables (сохранено `netfilter-persistent`); swap 2 GB включён.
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

Отличаются только шаги 1–4; с шага 5 всё одинаково, кроме шага 5.3 (в образе Azure нет правил iptables — пропустить) и пользователя `azureuser` вместо `ubuntu`.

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
