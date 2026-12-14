#!/usr/bin/env bash
# Обновление Internet Shop API на Ubuntu Server.
# Запуск администратором с sudo: sudo bash deploy/linux/update.sh [ветка]
# Порядок: backup → git pull → npm ci → prisma generate → migrate deploy →
# restart → health checks → smoke tests. Любая ошибка останавливает обновление.
set -euo pipefail

APP_DIR=/var/www/internet-shop
APP_USER=shop
SERVICE=internet-shop
ENV_FILE=/etc/internet-shop.env
RELEASE_FILE=/etc/internet-shop.release
BACKUP_DIR=/var/backups/internet-shop
BRANCH=${1:-main}

as_app() {
  sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && set -a && source '$ENV_FILE' && set +a && $1"
}

# Весь сценарий — одна функция: bash прочитает её целиком до запуска,
# поэтому git pull, меняющий этот файл, не нарушит выполнение.
main() {
  echo "== Текущее состояние"
  systemctl is-active "$SERVICE"
  PREVIOUS=$(sudo -u "$APP_USER" -H git -C "$APP_DIR" rev-parse --short HEAD)
  echo "Работает commit $PREVIOUS"

  echo "== Backup базы данных"
  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"
  DB_NAME=$(grep -E '^DATABASE_URL=' "$ENV_FILE" | sed -E 's#.*/([^/?]+)(\?.*)?$#\1#')
  BACKUP_FILE="$BACKUP_DIR/${DB_NAME}_$(date +%Y%m%d_%H%M%S)_${PREVIOUS}.sql"
  (cd / && sudo -u postgres pg_dump "$DB_NAME") > "$BACKUP_FILE"
  ls -lh "$BACKUP_FILE"

  echo "== Получение новой версии ($BRANCH)"
  sudo -u "$APP_USER" -H git -C "$APP_DIR" fetch origin
  sudo -u "$APP_USER" -H git -C "$APP_DIR" pull --ff-only origin "$BRANCH"
  CURRENT=$(sudo -u "$APP_USER" -H git -C "$APP_DIR" rev-parse --short HEAD)
  echo "Новый commit $CURRENT"

  echo "== Зависимости, Prisma Client и миграции"
  as_app "npm ci --omit=dev --no-audit --no-fund"
  as_app "npx prisma generate"
  as_app "npx prisma migrate deploy"

  echo "== Перезапуск сервиса"
  if ! cmp -s "$APP_DIR/deploy/linux/$SERVICE.service" "/etc/systemd/system/$SERVICE.service"; then
    cp "$APP_DIR/deploy/linux/$SERVICE.service" "/etc/systemd/system/$SERVICE.service"
    systemctl daemon-reload
    echo "Unit-файл $SERVICE.service обновлён из репозитория"
  fi
  echo "APP_VERSION=$CURRENT" > "$RELEASE_FILE"
  systemctl restart "$SERVICE"
  # На слабом сервере (1 GB, доля CPU) запуск занимает несколько секунд: ждём готовности до 60 с.
  for _ in $(seq 1 60); do
    curl -fsS -o /dev/null http://127.0.0.1:3000/health/live 2>/dev/null && break
    sleep 1
  done
  systemctl is-active "$SERVICE"

  echo "== Health checks"
  curl -fsS http://127.0.0.1:3000/health/live && echo
  curl -fsS http://127.0.0.1:3000/health/ready && echo
  curl -fsS http://127.0.0.1/health/ready && echo
  curl -fsS http://127.0.0.1/version | grep -q "\"$CURRENT\"" && echo "GET /version: release $CURRENT"

  echo "== Smoke tests через Nginx"
  as_app "node scripts/smoke-test.js http://127.0.0.1"

  echo "== Последние логи"
  journalctl -u "$SERVICE" -n 20 --no-pager -o cat

  echo
  echo "Обновление $PREVIOUS → $CURRENT завершено. Backup: $BACKUP_FILE"
  echo "Откат кода: sudo bash deploy/linux/rollback.sh $PREVIOUS"
}

main "$@"
exit
