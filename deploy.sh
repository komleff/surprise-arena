#!/usr/bin/env bash

set -euo pipefail

APP_NAME="surprise-arena"
SERVER_USER="root"
SERVER_HOST="72.56.235.153"
SSH_KEY="${HOME}/.ssh/deploy_key"

REMOTE_TMP_ARCHIVE="/tmp/deploy.tar.gz"
REMOTE_TMP_DIR="/tmp/${APP_NAME}-deploy"
REMOTE_APP_DIR="/opt/${APP_NAME}"

echo "==> Local build"
npm run build

echo "==> Create archive"
tar -czf /tmp/deploy.tar.gz \
  --exclude=node_modules \
  --exclude=.git \
  --exclude='client/dist' \
  --exclude='server/dist' \
  --exclude='.env' \
  --exclude='*.log' \
  .

echo "==> Upload archive to server"
scp -i "${SSH_KEY}" /tmp/deploy.tar.gz "${SERVER_USER}@${SERVER_HOST}:${REMOTE_TMP_ARCHIVE}"

echo "==> Deploy on server"
ssh -i "${SSH_KEY}" "${SERVER_USER}@${SERVER_HOST}" <<EOF
set -euo pipefail

echo "==> Prepare temp dir"
rm -rf "${REMOTE_TMP_DIR}"
mkdir -p "${REMOTE_TMP_DIR}"

echo "==> Extract archive"
tar -xzf "${REMOTE_TMP_ARCHIVE}" -C "${REMOTE_TMP_DIR}"

echo "==> Sync app files"
mkdir -p "${REMOTE_APP_DIR}"
rsync -av --delete "${REMOTE_TMP_DIR}/" "${REMOTE_APP_DIR}/"

echo "==> Install root dependencies if package.json exists"
cd "${REMOTE_APP_DIR}"
if [ -f package.json ]; then
  npm install
fi

echo "==> Build client if present"
if [ -d client ] && [ -f client/package.json ]; then
  cd client
  npm install
  npm run build
  cd ..
fi

echo "==> Install server dependencies if present"
if [ -d server ] && [ -f server/package.json ]; then
  cd server
  npm install
  cd ..
fi

echo "==> Restart app with pm2"
if command -v pm2 >/dev/null 2>&1; then
  pm2 restart all
  pm2 save
else
  echo "pm2 not found on server"
  exit 1
fi

echo "==> Cleanup"
rm -rf "${REMOTE_TMP_DIR}"
rm -f "${REMOTE_TMP_ARCHIVE}"

echo "==> Deploy complete"
EOF

echo "==> Done"c