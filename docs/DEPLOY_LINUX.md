# Развёртывание на Ubuntu Server — пошаговая инструкция

Приложение работает на собственном виртуальном сервере (VPS): Node.js-процессом управляет
**systemd**, снаружи запросы принимает **Nginx** (reverse proxy), данные хранятся в локальной
**PostgreSQL**. Готовые файлы конфигурации лежат в [`deploy/linux`](../deploy/linux):

| Файл | Куда копируется на сервере |
|---|---|
| `internet-shop.service` | `/etc/systemd/system/internet-shop.service` |
| `nginx-internet-shop.conf` | `/etc/nginx/sites-available/internet-shop` |
| `internet-shop.env.example` | `/etc/internet-shop.env` (заполняется секретами) |
| `update.sh`, `rollback.sh` | запускаются из каталога проекта |

Время: 1–2 часа при первом развёртывании.

Шаги 5–11, 13, 14, `update.sh` и `rollback.sh` проверены на Ubuntu 24.04 LTS (Node.js 22.24,
PostgreSQL 16, Nginx 1.24, systemd) в контейнере. Шаги 2–4 (SSH, UFW, swap) и 12 (certbot)
зависят от конкретного сервера и в контейнере не проверялись.

Обозначения в командах:

- `SERVER_IP` — публичный IP-адрес сервера;
- `<логин>` — логин на GitHub;
- строки, начинающиеся с `#`, — комментарии, вводить их не нужно;
- команды с `sudo` выполняются от администратора `deploy`, созданного на шаге 3.

---

## Содержание

1. [Схема развёртывания](#1-схема-развёртывания)
2. [Шаг 1. Сервер](#шаг-1-сервер)
3. [Шаг 2. Первое подключение по SSH](#шаг-2-первое-подключение-по-ssh)
4. [Шаг 3. Администратор и защита SSH](#шаг-3-администратор-и-защита-ssh)
5. [Шаг 4. Обновление системы, firewall, swap](#шаг-4-обновление-системы-firewall-swap)
6. [Шаг 5. Node.js 22 LTS](#шаг-5-nodejs-22-lts)
7. [Шаг 6. PostgreSQL](#шаг-6-postgresql)
8. [Шаг 7. Пользователь приложения и код](#шаг-7-пользователь-приложения-и-код)
9. [Шаг 8. Переменные окружения](#шаг-8-переменные-окружения)
10. [Шаг 9. Зависимости, миграции, seed](#шаг-9-зависимости-миграции-seed)
11. [Шаг 10. Служба systemd](#шаг-10-служба-systemd)
12. [Шаг 11. Nginx](#шаг-11-nginx)
13. [Шаг 12. HTTPS (если есть домен)](#шаг-12-https-если-есть-домен)
14. [Шаг 13. Проверка и smoke-тесты](#шаг-13-проверка-и-smoke-тесты)
15. [Шаг 14. Резервные копии базы](#шаг-14-резервные-копии-базы)
16. [Обновление приложения и контрольный список](#обновление-приложения-и-контрольный-список)
17. [Откат](#откат)
18. [Диагностика](#диагностика)
19. [Итоговый контрольный список](#итоговый-контрольный-список)

---

## 1. Схема развёртывания

```mermaid
flowchart LR
    client[Браузер / curl] -- ":80 / :443" --> ufw[UFW: открыты 22, 80, 443]
    ufw --> nginx[Nginx<br/>reverse proxy<br/>TLS, лимит тела 6 MB]
    nginx -- "http://127.0.0.1:3000<br/>X-Forwarded-For, X-Request-Id" --> node[systemd: internet-shop.service<br/>User=shop, Node.js 22<br/>backend/server.js]
    node -- "127.0.0.1:5432" --> pg[(PostgreSQL<br/>shop_db, роль shop_user)]
    node --> files[/var/www/internet-shop/storage<br/>изображения товаров/]
    env[/etc/internet-shop.env<br/>root:shop 640/] -. EnvironmentFile .-> node
    node -. stdout JSON .-> journal[journald<br/>journalctl -u internet-shop]
```

Снаружи доступны только порты 22 (SSH), 80 и 443 (Nginx). Node слушает `127.0.0.1:3000`,
PostgreSQL — `127.0.0.1:5432`: обойти прокси или подключиться к базе из интернета нельзя.

| Компонент | Расположение | Владелец |
|---|---|---|
| Код приложения | `/var/www/internet-shop` | `shop` |
| Секреты | `/etc/internet-shop.env` | `root:shop`, права `640` |
| Служба | `/etc/systemd/system/internet-shop.service` | `root` |
| Сайт Nginx | `/etc/nginx/sites-available/internet-shop` | `root` |
| Изображения товаров | `/var/www/internet-shop/storage/product-images` | `shop` |
| Резервные копии БД | `/var/backups/internet-shop` | `root`, права `700` |
| Логи приложения | `journalctl -u internet-shop` | — |
| Логи Nginx | `/var/log/nginx/internet-shop.access.log`, `.error.log` | — |

| Пользователь | Назначение |
|---|---|
| `deploy` | администратор: входит по SSH, выполняет `sudo` |
| `shop` | системный, без пароля и входа; от него работает приложение |
| `postgres` | суперпользователь PostgreSQL, только для администрирования |
| `shop_user` | роль PostgreSQL приложения, владелец базы `shop_db` |

---

## Шаг 1. Сервер

Подойдёт любой VPS-провайдер (в Казахстане — PS.kz, Hoster.kz; за рубежом — Hetzner, DigitalOcean
и др.) или виртуальная машина в VirtualBox / VMware с сетевым адаптером «Сетевой мост».

Минимальная конфигурация:

| Параметр | Значение |
|---|---|
| ОС | Ubuntu Server 24.04 LTS или 26.04 LTS |
| CPU / RAM | 1 vCPU / 1 GB (лучше 2 GB) |
| Диск | 10 GB+ |
| Доступ | публичный IPv4, вход по SSH |

При создании сервера в панели провайдера лучше сразу добавить свой публичный SSH-ключ (шаг 2.1);
если такой возможности нет, провайдер пришлёт пароль `root` на почту.

---

## Шаг 2. Первое подключение по SSH

### 2.1. SSH-ключ на своём компьютере

Windows 10/11 (PowerShell или Git Bash), macOS, Linux — одинаково:

```bash
ssh-keygen -t ed25519 -C "internet-shop vps"
# Enter file: Enter (по умолчанию ~/.ssh/id_ed25519)
# Passphrase: придумать фразу-пароль для ключа (рекомендуется)
cat ~/.ssh/id_ed25519.pub      # публичный ключ — его можно отдавать
```

Файл `id_ed25519` без `.pub` — **закрытый ключ**, его никому не передавать и не коммитить.

### 2.2. Подключение

```bash
ssh root@SERVER_IP
```

При первом подключении SSH спросит `Are you sure you want to continue connecting (yes/no)?` →
`yes`. Если вход по паролю — ввести пароль из письма провайдера (символы не отображаются).

---

## Шаг 3. Администратор и защита SSH

Работать постоянно под `root` опасно: любая ошибка выполняется с полными правами.

### 3.1. Пользователь `deploy` с правом sudo

На сервере под `root`:

```bash
adduser deploy                    # задать пароль (нужен для sudo), остальные поля — Enter
usermod -aG sudo deploy

# Перенести SSH-ключ: если ключ добавлен у провайдера, он лежит у root
mkdir -p /home/deploy/.ssh
cp /root/.ssh/authorized_keys /home/deploy/.ssh/
chown -R deploy:deploy /home/deploy/.ssh
chmod 700 /home/deploy/.ssh && chmod 600 /home/deploy/.ssh/authorized_keys
```

Если у `root` нет `authorized_keys` (вход был по паролю), выполнить **на своём компьютере**:

```bash
ssh-copy-id deploy@SERVER_IP      # в Windows PowerShell:
# type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh deploy@SERVER_IP "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys"
```

### 3.2. Проверить вход новым пользователем

**Не закрывая** текущую сессию `root`, в новом окне терминала:

```bash
ssh deploy@SERVER_IP              # должен пустить по ключу, без пароля сервера
sudo whoami                       # ввести пароль deploy → root
```

### 3.3. Запретить вход root и по паролю

Только после успешной проверки 3.2:

```bash
sudo nano /etc/ssh/sshd_config.d/99-hardening.conf
```

Содержимое файла:

```
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
```

Сохранить (`Ctrl+O`, `Enter`, `Ctrl+X`) и применить:

```bash
sudo sshd -t && sudo systemctl restart ssh
```

Ещё раз открыть **новое** окно и проверить `ssh deploy@SERVER_IP`. Если вход не работает —
исправлять из старой, ещё открытой сессии.

Дальше все команды выполняются от `deploy`.

---

## Шаг 4. Обновление системы, firewall, swap

### 4.1. Обновления и часовой пояс

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git ca-certificates unattended-upgrades
sudo timedatectl set-timezone Asia/Almaty
sudo reboot                       # если обновилось ядро; через минуту снова ssh deploy@SERVER_IP
```

`unattended-upgrades` автоматически ставит обновления безопасности.

### 4.2. Firewall UFW

```bash
sudo ufw allow OpenSSH            # сначала SSH, иначе можно потерять доступ!
sudo ufw enable                   # Proceed with operation (y|n)? y
sudo ufw status                   # Status: active, 22/tcp ALLOW
```

Порты 80/443 откроются на шаге 11, когда будет установлен Nginx.

### 4.3. Swap (для серверов с 1 GB RAM)

`npm ci` на 1 GB памяти может завершиться ошибкой нехватки памяти. Файл подкачки на 1 GB:

```bash
sudo fallocate -l 1G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h                           # строка Swap: 1.0Gi
```

---

## Шаг 5. Node.js 22 LTS

В стандартных репозиториях Ubuntu Node.js устаревший, поэтому используется репозиторий NodeSource:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource_setup.sh
less /tmp/nodesource_setup.sh     # просмотреть скрипт перед запуском (q — выход)
sudo bash /tmp/nodesource_setup.sh
sudo apt install -y nodejs
node --version                    # v22.18.0 или новее — обязательно ≥ 22.18
npm --version
which node                        # /usr/bin/node — этот путь указан в ExecStart службы
```

Версия ≥ 22.18 нужна потому, что сгенерированный Prisma Client написан на TypeScript, и Node.js
запускает его сам (type stripping) без дополнительных инструментов.

---

## Шаг 6. PostgreSQL

### 6.1. Установка

```bash
sudo apt install -y postgresql
sudo systemctl status postgresql --no-pager   # active (exited) — это нормально для обёртки
psql --version                    # 16 в Ubuntu 24.04, новее в 26.04 — оба варианта подходят
sudo ss -tlnp | grep 5432         # 127.0.0.1:5432 — слушает только локально
```

### 6.2. Роль и база приложения

Сгенерировать пароль без спецсимволов (его не придётся экранировать в `DATABASE_URL`):

```bash
openssl rand -hex 16              # например 3f9c1e...; сохранить — понадобится на шаге 8
```

Создать роль и базу:

```bash
sudo -u postgres psql
```

В консоли `psql` (подставить свой пароль):

```sql
CREATE ROLE shop_user LOGIN PASSWORD 'ВСТАВИТЬ_ПАРОЛЬ';
CREATE DATABASE shop_db OWNER shop_user ENCODING 'UTF8';
\l shop_db
\q
```

`shop_user` — владелец базы, поэтому сможет создавать таблицы при миграциях, но не является
суперпользователем и не имеет доступа к другим базам.

### 6.3. Проверить подключение по паролю

```bash
psql "postgresql://shop_user:ВСТАВИТЬ_ПАРОЛЬ@127.0.0.1:5432/shop_db" -c "SELECT current_user, version();"
```

Должна вывести `shop_user` и версию PostgreSQL. Ошибка `password authentication failed` —
неверный пароль; `connection refused` — служба не запущена.

---

## Шаг 7. Пользователь приложения и код

### 7.1. Системный пользователь `shop`

```bash
sudo adduser --system --group --home /home/shop --shell /usr/sbin/nologin shop
sudo mkdir -p /var/www/internet-shop
sudo chown shop:shop /var/www/internet-shop
```

У `shop` нет пароля и интерактивного входа. Если злоумышленник получит контроль над процессом
Node.js, он получит только права `shop`, а не `root` и не `deploy`.

### 7.2. Клонирование репозитория

**Публичный репозиторий:**

```bash
sudo -u shop -H git clone https://github.com/<логин>/internet-shop-api.git /var/www/internet-shop
```

**Приватный репозиторий** — через deploy key (ключ с доступом только на чтение одного репозитория):

```bash
sudo -u shop -H mkdir -p /home/shop/.ssh
sudo -u shop -H ssh-keygen -t ed25519 -N "" -f /home/shop/.ssh/github_deploy -C "internet-shop deploy key"
sudo cat /home/shop/.ssh/github_deploy.pub
```

GitHub → репозиторий → **Settings → Deploy keys → Add deploy key**: вставить ключ,
**Allow write access** не отмечать. Затем:

```bash
sudo -u shop -H bash -c 'cat > ~/.ssh/config <<EOF
Host github.com
  IdentityFile ~/.ssh/github_deploy
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config'
sudo -u shop -H ssh -T git@github.com          # yes → "successfully authenticated"
sudo -u shop -H git clone git@github.com:<логин>/internet-shop-api.git /var/www/internet-shop
```

### 7.3. Проверка

```bash
ls -la /var/www/internet-shop     # backend, frontend, prisma, deploy, package.json... владелец shop
sudo -u shop -H git -C /var/www/internet-shop log --oneline -3
```

---

## Шаг 8. Переменные окружения

Секреты хранятся вне каталога с кодом — в `/etc/internet-shop.env`.

```bash
sudo cp /var/www/internet-shop/deploy/linux/internet-shop.env.example /etc/internet-shop.env
openssl rand -hex 32              # это будет JWT_SECRET
sudo nano /etc/internet-shop.env
```

Заполнить:

| Переменная | Значение | Комментарий |
|---|---|---|
| `NODE_ENV` | `production` | |
| `HOST` | `127.0.0.1` | приложение доступно только через Nginx |
| `PORT` | `3000` | совпадает с `proxy_pass` в Nginx |
| `DATABASE_URL` | `postgresql://shop_user:ПАРОЛЬ@127.0.0.1:5432/shop_db?schema=public` | пароль из шага 6.2 |
| `JWT_SECRET` | результат `openssl rand -hex 32` | не короче 32 символов |
| `TRUST_PROXY` | `loopback` | доверять `X-Forwarded-For` только от Nginx на этом сервере |
| `LOG_LEVEL` | `info` | |
| `CORS_ORIGIN` | пусто | клиент на том же адресе |
| `SEED_ADMIN_EMAIL` | e-mail администратора | |
| `SEED_ADMIN_PASSWORD` | пароль администратора | после первого seed можно удалить строку |

Ограничить доступ:

```bash
sudo chown root:shop /etc/internet-shop.env
sudo chmod 640 /etc/internet-shop.env
ls -l /etc/internet-shop.env      # -rw-r----- 1 root shop ...
```

Читать файл могут только `root` и группа `shop`; `deploy` без `sudo` — не может.

---

## Шаг 9. Зависимости, миграции, seed

Вспомогательная функция для текущей сессии: выполнить команду от `shop` в каталоге проекта
с переменными из env-файла.

```bash
run_as_shop() { sudo -u shop -H bash -c "cd /var/www/internet-shop && set -a && source /etc/internet-shop.env && set +a && $1"; }
```

```bash
run_as_shop "npm ci --omit=dev"          # зависимости без jest/supertest: ~1–2 минуты
run_as_shop "npx prisma generate"        # ✔ Generated Prisma Client
run_as_shop "npx prisma migrate deploy"  # All migrations have been successfully applied.
run_as_shop "npm run db:seed"            # Seed admin ...: created; Seed: 3 categories, 7 products checked
```

Пробный запуск вручную (остановить `Ctrl+C`):

```bash
run_as_shop "node backend/server.js"
# {"level":30,...,"msg":"HTTP server started","host":"127.0.0.1","port":3000}
```

Во втором окне SSH: `curl http://127.0.0.1:3000/health/ready` → `{"status":"ready","checks":{"database":"up"}}`.

---

## Шаг 10. Служба systemd

systemd запускает приложение при загрузке сервера, перезапускает при падении и собирает логи.

```bash
# Метка версии для GET /version (дальше её обновляют update.sh и rollback.sh)
echo "APP_VERSION=$(sudo -u shop -H git -C /var/www/internet-shop rev-parse --short HEAD)" | sudo tee /etc/internet-shop.release

sudo cp /var/www/internet-shop/deploy/linux/internet-shop.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now internet-shop
systemctl status internet-shop --no-pager
```

Ожидаемо: `Active: active (running)`, `Main PID: ... (node)`.

Что задано в unit-файле:

| Директива | Значение | Зачем |
|---|---|---|
| `User`, `Group` | `shop` | процесс без прав root |
| `WorkingDirectory` | `/var/www/internet-shop` | относительные пути (`storage/`) от корня проекта |
| `EnvironmentFile` | `/etc/internet-shop.env` | переменные окружения |
| `EnvironmentFile=-` | `/etc/internet-shop.release` | `APP_VERSION=<commit>` для `GET /version`; `-` — файл необязателен |
| `ExecStart` | `/usr/bin/node .../backend/server.js` | команда запуска |
| `Restart=on-failure`, `RestartSec=5` | | перезапуск через 5 с после падения |
| `KillSignal=SIGTERM`, `TimeoutStopSec=20` | | приложению 10 с на graceful shutdown, systemd ждёт 20 |
| `NoNewPrivileges`, `PrivateTmp`, `ProtectHome` | | изоляция процесса |
| `ProtectSystem=strict` + `ReadWritePaths=.../storage` | | запись разрешена только в каталог изображений |

Проверки:

```bash
curl http://127.0.0.1:3000/api/health        # {"status":"ok",...}
journalctl -u internet-shop -n 20 --no-pager # логи запуска
sudo systemctl restart internet-shop         # перезапуск
journalctl -u internet-shop -n 5 --no-pager  # Shutdown started → Shutdown completed → Application starting
```

Проверка автоперезапуска:

```bash
sudo systemctl kill -s SIGKILL internet-shop   # имитация падения
sleep 6 && systemctl status internet-shop --no-pager   # снова active (running), новый PID
```

---

## Шаг 11. Nginx

### 11.1. Установка и подключение сайта

```bash
sudo apt install -y nginx
sudo cp /var/www/internet-shop/deploy/linux/nginx-internet-shop.conf /etc/nginx/sites-available/internet-shop
sudo ln -s /etc/nginx/sites-available/internet-shop /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default   # убрать стандартную страницу «Welcome to nginx»
sudo nginx -t                                  # syntax is ok / test is successful
sudo systemctl reload nginx
```

Что делает конфигурация:

- принимает запросы на порт 80 для любого имени хоста (`server_name _`);
- передаёт их на `http://127.0.0.1:3000`;
- добавляет заголовки `X-Forwarded-For`, `X-Forwarded-Proto` (реальный IP и протокол клиента)
  и `X-Request-Id` (общий идентификатор запроса в логах Nginx и приложения);
- `client_max_body_size 6m` — пропускает изображения до 5 MB, точный лимит проверяет приложение.

### 11.2. Открыть HTTP/HTTPS в firewall

```bash
sudo ufw allow 'Nginx Full'       # 80 и 443
sudo ufw status                   # OpenSSH и Nginx Full — ALLOW
```

### 11.3. Проверка снаружи

На своём компьютере открыть в браузере `http://SERVER_IP` — каталог магазина.
Или: `curl http://SERVER_IP/api/health`.

Проверить, что порты приложения и базы закрыты извне:

```bash
curl --max-time 5 http://SERVER_IP:3000/api/health   # timeout — порт недоступен, это правильно
```

---

## Шаг 12. HTTPS (если есть домен)

Без домена сайт работает по `http://SERVER_IP` — для учебной сдачи этого достаточно.
Если есть домен:

1. У регистратора домена создать A-запись `shop.example.kz → SERVER_IP`, дождаться
   применения (`nslookup shop.example.kz` показывает IP сервера).
2. В `/etc/nginx/sites-available/internet-shop` заменить `server_name _;` на
   `server_name shop.example.kz;`, затем `sudo nginx -t && sudo systemctl reload nginx`.
3. Получить сертификат Let's Encrypt:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d shop.example.kz
# e-mail для уведомлений, согласие с условиями, redirect HTTP → HTTPS: да
sudo certbot renew --dry-run      # проверка автопродления (таймер systemd уже настроен)
```

Приложение менять не нужно: Nginx передаёт `X-Forwarded-Proto: https`, а `TRUST_PROXY=loopback`
позволяет Express учитывать этот заголовок.

---

## Шаг 13. Проверка и smoke-тесты

С **своего компьютера**, из каталога проекта:

```bash
npm run smoke -- http://SERVER_IP
SMOKE_EMAIL=admin@example.com SMOKE_PASSWORD='пароль администратора' npm run smoke -- http://SERVER_IP
```

Ожидаемо: все строки `PASS` и `All smoke tests passed`. Проверяются `/health/live`,
`/api/health/ready`, `/version`, каталог, 404 для несуществующего товара, 401 без токена,
а с учётными данными — вход, `/auth/me` и `/orders/my`.

В браузере: регистрация, корзина, заказ, админ-панель, загрузка изображения
(изображения на VPS сохраняются между перезапусками, в отличие от Render Free).

Адрес `http://SERVER_IP` (или домен) записать в `README.md` и в отчёт.

---

## Шаг 14. Резервные копии базы

Ежедневная копия в 03:30 с хранением 14 дней:

```bash
sudo mkdir -p /var/backups/internet-shop && sudo chmod 700 /var/backups/internet-shop
sudo nano /etc/cron.d/internet-shop-backup
```

Содержимое (одна строка после `SHELL`):

```
SHELL=/bin/bash
30 3 * * * root sudo -u postgres pg_dump shop_db | gzip > /var/backups/internet-shop/shop_db_$(date +\%Y\%m\%d).sql.gz && find /var/backups/internet-shop -name '*.sql.gz' -mtime +14 -delete
```

Проверить вручную ту же команду и восстановление в отдельную базу:

```bash
sudo bash -c "cd / && sudo -u postgres pg_dump shop_db | gzip > /var/backups/internet-shop/manual.sql.gz"
sudo ls -lh /var/backups/internet-shop
sudo -u postgres createdb shop_restore_check
sudo bash -c "gunzip -c /var/backups/internet-shop/manual.sql.gz | sudo -u postgres psql -q shop_restore_check"
sudo -u postgres psql shop_restore_check -c "SELECT count(*) FROM products;"
sudo -u postgres dropdb shop_restore_check
```

Копии на том же сервере не спасут при потере сервера — периодически скачивать их к себе:
`scp deploy@SERVER_IP:/var/backups/internet-shop/*.sql.gz .` (предварительно
`sudo chmod 644` нужному файлу или копировать через `sudo cp` в домашний каталог).

---

## Обновление приложения и контрольный список

### Автоматически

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
- [ ] Сделан backup: `sudo -u postgres pg_dump shop_db > /var/backups/internet-shop/shop_db_ДАТА.sql`.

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
- [ ] `curl http://127.0.0.1/version` → новый commit / версия.
- [ ] `npm run smoke -- http://127.0.0.1` → `All smoke tests passed`.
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
sudo bash -c "cd / && sudo -u postgres psql -q shop_db < /var/backups/internet-shop/<файл>.sql"
sudo bash deploy/linux/rollback.sh <commit>
```

После отката — повторить smoke-тесты и разобрать причину по `journalctl` и `requestId`.

---

## Диагностика

```bash
systemctl status internet-shop --no-pager
journalctl -u internet-shop -f                     # логи в реальном времени (Ctrl+C — выход)
journalctl -u internet-shop -p err --since today   # только ошибки за сегодня
journalctl -u internet-shop | grep <requestId>     # конкретный запрос по requestId из ответа
sudo ss -tlnp | grep -E ':80|:443|:3000|:5432'     # какие процессы слушают порты
sudo tail -f /var/log/nginx/internet-shop.error.log
sudo nginx -t
```

| Симптом | Причина | Что делать |
|---|---|---|
| `502 Bad Gateway` | служба не запущена или упала | `systemctl status`, `journalctl -u internet-shop -n 50` |
| служба в цикле перезапусков, `Missing required environment variable` | не заполнен `/etc/internet-shop.env` | исправить файл, `sudo systemctl restart internet-shop` |
| `JWT_SECRET must be at least 32 characters` | короткий секрет | `openssl rand -hex 32` |
| `/health/ready` → 503 | PostgreSQL недоступна или неверный `DATABASE_URL` | `systemctl status postgresql`, проверка из шага 6.3 |
| `P1000 Authentication failed` при миграции | неверный пароль `shop_user` | `ALTER ROLE shop_user PASSWORD '...'` и env-файл |
| `EACCES` при загрузке изображения | у `shop` нет прав на `storage` | `sudo chown -R shop:shop /var/www/internet-shop/storage` |
| `413 Request Entity Too Large` (страница Nginx) | файл больше `client_max_body_size` | ожидаемо для файлов > 6 MB |
| все клиенты получают 429 | `TRUST_PROXY` не `loopback` | исправить env-файл, перезапустить |
| `Permission denied (publickey)` при SSH | ключ не скопирован в `authorized_keys` | войти через консоль провайдера, проверить шаг 3.1 |
| `git pull` → `Not possible to fast-forward` | на сервере правили файлы или история на GitHub переписана | `sudo -u shop -H git -C /var/www/internet-shop status`, вернуть локальные изменения |
| `fatal: detected dubious ownership` | git запущен от другого пользователя | выполнять git через `sudo -u shop -H` |
| `npm ci` завершается `Killed` | нехватка памяти | swap из шага 4.3 |
| страница без стилей при доступе по HTTP | — | в проекте уже исправлено (CSP без `upgrade-insecure-requests`) |

---

## Итоговый контрольный список

- [ ] Вход по SSH только по ключу, `root` запрещён, UFW активен (22, 80, 443).
- [ ] Node.js ≥ 22.18, PostgreSQL слушает только `127.0.0.1`.
- [ ] Роль `shop_user` — владелец `shop_db`, не суперпользователь.
- [ ] Код в `/var/www/internet-shop`, владелец `shop`.
- [ ] `/etc/internet-shop.env`: `root:shop`, `640`, `HOST=127.0.0.1`, `TRUST_PROXY=loopback`.
- [ ] Миграции применены, seed выполнен.
- [ ] `internet-shop.service` — `enabled`, `active (running)`, перезапускается после `SIGKILL`.
- [ ] `nginx -t` без ошибок, стандартный сайт отключён, порт 3000 снаружи недоступен.
- [ ] `npm run smoke -- http://SERVER_IP` → `All smoke tests passed`.
- [ ] Ежедневный backup настроен и проверено восстановление.
- [ ] Адрес сервера записан в README и отчёт.
