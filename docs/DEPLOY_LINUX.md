# Развёртывание на Ubuntu Server (systemd + Nginx)

Файлы конфигурации лежат в [`deploy/linux`](../deploy/linux).

## Схема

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

Наружу открыт только Nginx. Node слушает `127.0.0.1:3000`, PostgreSQL — `127.0.0.1:5432`,
поэтому обойти прокси или подключиться к базе из интернета нельзя.

| Компонент | Расположение |
|---|---|
| Код | `/var/www/internet-shop` (владелец `shop`) |
| Секреты | `/etc/internet-shop.env` (`root:shop`, `640`) |
| Unit | `/etc/systemd/system/internet-shop.service` |
| Nginx | `/etc/nginx/sites-available/internet-shop` |
| Изображения | `/var/www/internet-shop/storage/product-images` |
| Backup БД | `/var/backups/internet-shop` |
| Логи | `journalctl -u internet-shop`, `/var/log/nginx/internet-shop.*.log` |

## Первичная установка

```bash
# 1. Пакеты: Node.js 22 LTS из NodeSource, PostgreSQL, Nginx, git
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs postgresql nginx git
node --version                      # v22.18 или новее

# 2. Системный пользователь без входа в shell
sudo adduser --system --group --home /var/www/internet-shop shop

# 3. База и роль приложения (пароль — свой)
sudo -u postgres psql -c "CREATE ROLE shop_user LOGIN PASSWORD 'STRONG_PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE shop_db OWNER shop_user;"

# 4. Код
sudo -u shop git clone https://github.com/USER/internet-shop-api.git /var/www/internet-shop
cd /var/www/internet-shop

# 5. Переменные окружения
sudo cp deploy/linux/internet-shop.env.example /etc/internet-shop.env
sudo nano /etc/internet-shop.env    # DATABASE_URL, JWT_SECRET (openssl rand -hex 32), SEED_ADMIN_PASSWORD
sudo chown root:shop /etc/internet-shop.env
sudo chmod 640 /etc/internet-shop.env

# 6. Зависимости, Prisma Client, миграции, seed — от имени shop
run_as_shop() { sudo -u shop bash -c "cd /var/www/internet-shop && set -a && source /etc/internet-shop.env && set +a && $1"; }
run_as_shop "npm ci --omit=dev"
run_as_shop "npx prisma generate"
run_as_shop "npx prisma migrate deploy"
run_as_shop "npm run db:seed"

# 7. systemd
sudo cp deploy/linux/internet-shop.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now internet-shop
systemctl status internet-shop
curl http://127.0.0.1:3000/health/ready

# 8. Nginx
sudo cp deploy/linux/nginx-internet-shop.conf /etc/nginx/sites-available/internet-shop
sudo ln -s /etc/nginx/sites-available/internet-shop /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# 9. Firewall
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable

# 10. HTTPS (если есть домен, направленный на сервер)
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d shop.example.com
```

Проверка с другого компьютера: `npm run smoke -- http://SERVER_IP`.

## Почему так

- **`HOST=127.0.0.1`** — приложение недоступно напрямую, только через Nginx.
- **`TRUST_PROXY=loopback`** — Express верит `X-Forwarded-For` только от Nginx на этом же сервере:
  rate limit видит настоящий IP клиента, а подделать заголовок извне нельзя.
- **`EnvironmentFile`** — секреты не лежат в каталоге с кодом и не попадают в git;
  читать их может только root и группа `shop`.
- **`Restart=on-failure`** — systemd поднимет процесс после падения; `TimeoutStopSec=20` больше,
  чем 10 секунд, которые приложение даёт себе на graceful shutdown.
- **`ProtectSystem=strict` + `ReadWritePaths`** — процесс может писать только в каталог изображений.
- **`client_max_body_size 6m`** — Nginx пропускает файлы до 5 MB, точный лимит проверяет multer.

## Обновление

Автоматически: `sudo bash deploy/linux/update.sh` (скрипт останавливается на первой ошибке).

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
- [ ] `journalctl -u internet-shop -n 50` — нет ошибок уровня `error`/`fatal`.

**Если проверка не прошла — откат**
- [ ] Код: `sudo bash deploy/linux/rollback.sh <прошлый commit>`.
- [ ] Если новая миграция сломала данные: `sudo systemctl stop internet-shop`, восстановить backup
      (`sudo -u postgres psql -c "DROP DATABASE shop_db"`, `CREATE DATABASE shop_db OWNER shop_user`,
      `sudo -u postgres psql shop_db < backup.sql`), затем `rollback.sh`.
- [ ] Повторить smoke tests, разобрать причину по `journalctl` и `requestId`.

## Диагностика

```bash
systemctl status internet-shop
journalctl -u internet-shop -f                    # живые логи
journalctl -u internet-shop -p err --since today  # только ошибки
sudo ss -tlnp | grep -E ':80|:3000|:5432'         # кто какой порт слушает
sudo tail -f /var/log/nginx/internet-shop.error.log
```

| Симптом | Где искать |
|---|---|
| `502 Bad Gateway` | сервис не запущен или упал — `systemctl status`, `journalctl` |
| `/health/ready` → 503 | PostgreSQL недоступна или неверный `DATABASE_URL` |
| сервис не стартует, `Missing required environment variable` | `/etc/internet-shop.env` |
| `413` при загрузке | файл больше 5 MB (или `client_max_body_size`) |
| все клиенты получают 429 | не задан `TRUST_PROXY=loopback` |
