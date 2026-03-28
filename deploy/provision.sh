#!/usr/bin/env bash
# Справочный скрипт провижининга нового VPS для Surprise Arena
# НЕ запускать бездумно — проверять каждый шаг вручную
# Предполагается Ubuntu 22.04+ / Debian 12+
set -euo pipefail

echo "=== Surprise Arena — Провижининг сервера ==="

# 1. Обновление системы
apt update && apt upgrade -y

# 2. Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
node -v

# 3. PM2
npm install -g pm2
pm2 startup

# 4. Nginx
apt install -y nginx
systemctl enable nginx

# 5. PostgreSQL 15
apt install -y postgresql-15
systemctl enable postgresql

# 6. Certbot (Let's Encrypt)
apt install -y certbot python3-certbot-nginx

# 7. Создание директорий
mkdir -p /opt/surprise-arena/{server,client/dist,shared,config}
mkdir -p /var/log/surprise-arena
mkdir -p /opt/backups

# 8. PostgreSQL — база и пользователь
echo ">>> Создай базу вручную:"
echo "  sudo -u postgres psql"
echo "  CREATE USER surprise WITH PASSWORD 'ВАШ_ПАРОЛЬ';"
echo "  CREATE DATABASE surprise_arena OWNER surprise;"
echo "  \\q"

# 9. Конфигурация
echo ">>> Скопируй .env.example в /opt/surprise-arena/.env.local и заполни"
echo ">>> chmod 600 /opt/surprise-arena/.env.local"

# 10. Nginx — конфиг
echo ">>> Скопируй deploy/nginx/surprise-arena.conf в /etc/nginx/sites-available/"
echo ">>> Замени YOUR_DOMAIN на реальный домен"
echo ">>> ln -s /etc/nginx/sites-available/surprise-arena.conf /etc/nginx/sites-enabled/"
echo ">>> nginx -t && systemctl reload nginx"

# 11. SSL
echo ">>> certbot --nginx -d ВАШ_ДОМЕН"

# 12. Бэкап БД (cron)
echo ">>> Добавь в crontab:"
echo "  0 4 * * * pg_dump surprise_arena | gzip > /opt/backups/sa_\$(date +\\%Y\\%m\\%d).sql.gz"

# 13. PM2 logrotate
pm2 install pm2-logrotate

echo "=== Провижининг завершён. Запусти deploy/deploy.sh для первого деплоя ==="
