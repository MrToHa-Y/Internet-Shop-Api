#!/usr/bin/env bash
# Ежедневная резервная копия базы Internet Shop API (pg_dump), хранятся 14 последних дней.
# Установка на сервер (файл копируется, чтобы cron от root не запускал код из каталога,
# который может изменить пользователь shop):
#   sudo install -o root -g root -m 755 deploy/linux/backup.sh /usr/local/sbin/internet-shop-backup
#   echo '30 3 * * * root /usr/local/sbin/internet-shop-backup' | sudo tee /etc/cron.d/internet-shop-backup
# Проверка: sudo /usr/local/sbin/internet-shop-backup && sudo ls -lh /var/backups/internet-shop
set -euo pipefail

ENV_FILE=/etc/internet-shop.env
BACKUP_DIR=/var/backups/internet-shop
KEEP_DAYS=14

DB_NAME=$(grep -E '^DATABASE_URL=' "$ENV_FILE" | sed -E 's#.*/([^/?]+)(\?.*)?$#\1#')
BACKUP_FILE="$BACKUP_DIR/${DB_NAME}_$(date +%Y%m%d_%H%M%S)_daily.sql"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
umask 077
(cd / && sudo -u postgres pg_dump "$DB_NAME") > "$BACKUP_FILE"

# Удаляются только ежедневные копии; копии, сделанные update.sh перед выпуском, остаются.
find "$BACKUP_DIR" -name "${DB_NAME}_*_daily.sql" -mtime +"$KEEP_DAYS" -delete
echo "Backup: $BACKUP_FILE ($(du -h "$BACKUP_FILE" | cut -f1))"
