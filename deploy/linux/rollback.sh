#!/usr/bin/env bash
# Откат кода на предыдущий рабочий commit: sudo bash deploy/linux/rollback.sh <commit>
# Схему базы не откатывает: если новая миграция несовместима со старым кодом,
# нужно отдельно восстановить backup из /var/backups/internet-shop (см. docs/DEPLOY_LINUX.md).
set -euo pipefail

APP_DIR=/var/www/internet-shop
APP_USER=shop
SERVICE=internet-shop
ENV_FILE=/etc/internet-shop.env
RELEASE_FILE=/etc/internet-shop.release
TARGET=${1:?Укажите commit, например: rollback.sh 1a2b3c4}

as_app() {
  sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && set -a && source '$ENV_FILE' && set +a && $1"
}

# Одна функция: git checkout может заменить этот файл во время выполнения.
main() {
  sudo -u "$APP_USER" -H git -C "$APP_DIR" log --oneline -5
  sudo -u "$APP_USER" -H git -C "$APP_DIR" checkout --detach "$TARGET"
  CURRENT=$(sudo -u "$APP_USER" -H git -C "$APP_DIR" rev-parse --short HEAD)

  as_app "npm ci --omit=dev --no-audit --no-fund"
  as_app "npx prisma generate"

  echo "APP_VERSION=$CURRENT" > "$RELEASE_FILE"
  systemctl restart "$SERVICE"
  # На слабом сервере (1 GB, доля CPU) запуск занимает несколько секунд: ждём готовности до 60 с.
  for _ in $(seq 1 60); do
    curl -fsS -o /dev/null http://127.0.0.1:3000/health/live 2>/dev/null && break
    sleep 1
  done
  systemctl is-active "$SERVICE"
  curl -fsS http://127.0.0.1:3000/health/ready && echo
  curl -fsS http://127.0.0.1/version && echo
  as_app "node scripts/smoke-test.js http://127.0.0.1"

  echo "Откат на $CURRENT выполнен."
  echo "Вернуться к ветке после исправления: sudo -u $APP_USER -H git -C $APP_DIR switch main"
}

main "$@"
exit
