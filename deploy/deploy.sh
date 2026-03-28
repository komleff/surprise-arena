#!/usr/bin/env bash
# Скрипт деплоя Surprise Arena на production-сервер
# Использование: ./deploy/deploy.sh [--skip-build]
set -euo pipefail

# --- Конфигурация ---
SERVER_USER="root"
SERVER_HOST="72.56.235.153"
SERVER_DIR="/opt/surprise-arena"
SSH_TARGET="${SERVER_USER}@${SERVER_HOST}"

# --- Цвета ---
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'
step() { echo -e "${GREEN}▸ $1${NC}"; }
warn() { echo -e "${YELLOW}⚠ $1${NC}"; }

# --- Сборка ---
if [[ "${1:-}" != "--skip-build" ]]; then
  step "Сборка проекта..."
  npm run build
else
  warn "Сборка пропущена (--skip-build)"
fi

step "Копирование SQL миграций в dist..."
mkdir -p server/dist/db
cp -r server/src/db/migrations server/dist/db/

# --- Бэкап на сервере ---
step "Бэкап текущей версии на сервере..."
ssh "${SSH_TARGET}" "
  if [ -d ${SERVER_DIR}/server/dist ]; then
    cp -r ${SERVER_DIR}/server/dist ${SERVER_DIR}/server/dist.bak
  fi
  if [ -d ${SERVER_DIR}/client/dist ]; then
    cp -r ${SERVER_DIR}/client/dist ${SERVER_DIR}/client/dist.bak
  fi
"

# --- Деплой файлов ---
step "Деплой серверного кода..."
rsync -avz --delete \
  server/dist/ "${SSH_TARGET}:${SERVER_DIR}/server/dist/"
rsync -avz server/package.json "${SSH_TARGET}:${SERVER_DIR}/server/"

step "Деплой клиента..."
rsync -avz --delete \
  client/dist/ "${SSH_TARGET}:${SERVER_DIR}/client/dist/"

step "Деплой shared..."
rsync -avz --delete \
  shared/dist/ "${SSH_TARGET}:${SERVER_DIR}/shared/dist/"
rsync -avz shared/package.json "${SSH_TARGET}:${SERVER_DIR}/shared/"

step "Деплой конфигурации..."
rsync -avz config/balance.json "${SSH_TARGET}:${SERVER_DIR}/config/"
rsync -avz deploy/ecosystem.config.js "${SSH_TARGET}:${SERVER_DIR}/"

# --- Миграции и перезапуск ---
step "Миграции БД и перезапуск PM2..."
ssh "${SSH_TARGET}" "
  cd ${SERVER_DIR}
  node server/dist/db/migrate.js
  pm2 reload ecosystem.config.js --update-env
"

# --- Проверка ---
step "Проверка здоровья..."
sleep 3
ssh "${SSH_TARGET}" "curl -sf http://localhost:3000/health" && echo "" || warn "Health check не прошёл"

step "Деплой завершён!"
echo "  Логи: ssh ${SSH_TARGET} 'pm2 logs --lines 50'"
