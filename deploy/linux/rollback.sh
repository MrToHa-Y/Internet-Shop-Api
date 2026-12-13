#!/usr/bin/env bash
# Откат кода на предыдущий рабочий commit: sudo bash deploy/linux/rollback.sh <commit>
# Схему базы не откатывает: если новая миграция несовместима со старым кодом,
# нужно отдельно восстановить backup из /var/backups/internet-shop (см. docs/DEPLOY_LINUX.md).
set -euo pipefail

APP_DIR=/var/www/internet-shop
APP_USER=shop
SERVICE=internet-shop
ENV_FILE=/etc/internet-shop.env
TARGET=${1:?Укажите commit, например: rollback.sh 1a2b3c4}

as_app() {
  sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && set -a && source '$ENV_FILE' && set +a && $1"
}

sudo -u "$APP_USER" -H git -C "$APP_DIR" log --oneline -5
sudo -u "$APP_USER" -H git -C "$APP_DIR" checkout --detach "$TARGET"

as_app "npm ci --omit=dev"
as_app "npx prisma generate"

systemctl restart "$SERVICE"
sleep 3
systemctl is-active "$SERVICE"
curl -fsS http://127.0.0.1:3000/health/ready && echo
as_app "node scripts/smoke-test.js http://127.0.0.1"

echo "Откат на $TARGET выполнен. Вернуться к ветке: git -C $APP_DIR switch main"
