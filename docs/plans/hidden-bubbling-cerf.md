# План: Релиз v0.1 и деплой на новый сервер

## Context

Surprise Arena v0.1.0 готов к релизу (Sprint 3.4 audit fixes завершён). Нужно развернуть проект на **новом облачном сервере** (Slime Arena на 147.45.147.175 остаётся как есть). Домен пока неизвестен — всё через env vars, без хардкода.

Стек: Preact+Vite (клиент), Express+Colyseus+PostgreSQL (сервер), shared пакет. Два серверных процесса: MetaServer (REST, порт 3000) и MatchServer (WebSocket, порт 2567).

**Референс:** Slime Arena (`../slime-arena/`) имеет `.env.example` (~116 переменных), Docker-инфру с supervisord, скрипты бэкапа. Часть настроек (JWT, OAuth Yandex/VK) переиспользуема.

---

## Блокеры в коде (3 фикса перед деплоем)

### 1. WebSocket URL в клиенте
**Файл:** `client/src/services/DuelClient.ts:70-73`
**Проблема:** Клиент подключается напрямую к `hostname:2567`, но в production порт 2567 не должен быть открыт наружу — WS идёт через nginx `/ws/`.
**Фикс:** Заменить на `VITE_COLYSEUS_URL` || `${protocol}://${host}/ws`

### 2. CORS в production
**Файл:** `server/src/meta/server.ts:21-45`
**Проблема:** В production разрешён только `localhost`. Нужен production домен.
**Фикс:** Читать `CORS_ORIGIN` из env var. Домен временный и будет меняться — только через конфиг.

### 3. dotenv пути несогласованы
**Файлы:** `server/src/meta/server.ts:6`, `server/src/index.ts:9`
- `server.ts` → компилируется в `dist/meta/server.js` → `../../.env.local` = `server/.env.local`
- `index.ts` → компилируется в `dist/index.js` → `../../.env.local` = корень проекта `.env.local`
**Фикс:** Привести к единому пути, например `path.resolve(process.cwd(), '.env.local')` или просто оба на корень проекта.

---

## Инфраструктурные файлы (создать)

### 1. `deploy/ecosystem.config.js` — PM2 конфиг
Два процесса:
- `surprise-meta` → `node server/dist/meta/server.js` (Express REST)
- `surprise-match` → `node server/dist/index.js` (Colyseus WS)
- `cwd: /opt/surprise-arena`, single instance каждый (Colyseus stateful, HourlyPrize setInterval)
- Логи в `/var/log/surprise-arena/`

### 2. `deploy/nginx/surprise-arena.conf`

- HTTP → HTTPS redirect
- SSL через Let's Encrypt
- `location /` → static files из `/opt/surprise-arena/client/dist` + SPA fallback
- `location /api/` → proxy к `127.0.0.1:3000`
- `location /ws/` → proxy к `127.0.0.1:2567` с WebSocket upgrade, `proxy_read_timeout 86400`

### 3. `.env.example` — шаблон переменных окружения
```
NODE_ENV=production
DATABASE_URL=postgresql://surprise:CHANGE_ME@localhost:5432/surprise_arena
META_PORT=3000
META_HOST=127.0.0.1
MATCH_PORT=2567
MATCH_HOST=127.0.0.1
JWT_SECRET=CHANGE_ME
CORS_ORIGIN=https://<your-domain>
YANDEX_APP_SECRET=...   # переиспользовать из slime-arena
VK_CLIENT_SECRET=...    # переиспользовать из slime-arena
```

### 4. `deploy/deploy.sh` — скрипт деплоя
Build → rsync → migrations → PM2 reload. Подробности ниже.

### 5. `deploy/provision.sh` — one-time provisioning (справочный)

---

## Провижининг сервера (однократно, новый сервер)

**Сервер:** новый облачный VPS (арендуется отдельно, Slime Arena не трогаем).

1. Установить: Node.js 20 LTS, PM2 (`npm i -g pm2`), nginx, PostgreSQL 15, certbot
2. Создать директории: `/opt/surprise-arena`, `/var/log/surprise-arena`, `/opt/backups`
3. PostgreSQL:
   ```sql
   CREATE USER surprise WITH PASSWORD '...';
   CREATE DATABASE surprise_arena OWNER surprise;
   ```

4. **Бэкап БД** — настроить cron сразу:

   ```bash
   0 4 * * * pg_dump surprise_arena | gzip > /opt/backups/sa_$(date +\%Y\%m\%d).sql.gz
   ```
5. DNS: настроить A-запись домена → IP нового сервера
6. Nginx: положить конфиг, `nginx -t && systemctl reload nginx`
7. SSL: `certbot --nginx -d <domain>`
8. `.env.local` на сервере: `/opt/surprise-arena/.env.local`, `chmod 600`
   - **Референс:** `../slime-arena/.env.example` — переиспользовать OAuth ключи (YANDEX_APP_SECRET, VK_CLIENT_SECRET), JWT_SECRET сгенерировать новый
9. PM2 startup: `pm2 startup` для автозапуска при reboot

---

## Деплой (повторяемый процесс)

```bash
# Локально
npm ci && npm run build
cp -r server/src/db/migrations server/dist/db/  # SQL файлы нужны в runtime

# Rsync на сервер
rsync -avz --delete server/dist/ server/package.json  user@147.45.147.175:/opt/surprise-arena/server/
rsync -avz --delete client/dist/                       user@147.45.147.175:/opt/surprise-arena/client/dist/
rsync -avz --delete shared/dist/ shared/package.json   user@147.45.147.175:/opt/surprise-arena/shared/
rsync -avz config/balance.json                         user@147.45.147.175:/opt/surprise-arena/config/
rsync -avz deploy/ecosystem.config.js                  user@147.45.147.175:/opt/surprise-arena/
# + node_modules (или npm ci --production на сервере)

# На сервере
cd /opt/surprise-arena
node server/dist/db/migrate.js
pm2 reload ecosystem.config.js
```

**Быстрое обновление баланса** (без ребилда):
```bash
rsync config/balance.json user@147.45.147.175:/opt/surprise-arena/config/
ssh user@147.45.147.175 "pm2 reload all"
```

---

## Мониторинг

- `pm2 monit` / `pm2 logs` — процессы
- Health check: `curl https://<domain>/health`
- `pm2 install pm2-logrotate` — ротация логов
- Cron бэкап БД: `0 4 * * * pg_dump surprise_arena | gzip > /opt/backups/sa_$(date +\%Y\%m\%d).sql.gz`

---

## Откат

```bash
# Перед деплоем скрипт делает бэкап:
ssh server "cp -r /opt/surprise-arena/server/dist /opt/surprise-arena/server/dist.bak"
# Откат:
ssh server "mv server/dist server/dist.fail && mv server/dist.bak server/dist && pm2 reload all"
```
БД: `pg_dump` перед каждым деплоем. Восстановление: `psql surprise_arena < backup.sql`.

---

## Порядок работы

| # | Задача | Тип |
|---|--------|-----|
| 1 | Фикс WebSocket URL в DuelClient.ts | code |
| 2 | Фикс CORS для production домена | code |
| 3 | Унификация dotenv путей | code |
| 4 | Создать `deploy/ecosystem.config.js` | infra |
| 5 | Создать `deploy/nginx/<domain>.conf` | infra |
| 6 | Создать `.env.example` | infra |
| 7 | Создать `deploy/deploy.sh` | infra |
| 8 | Создать `deploy/provision.sh` (справочный) | infra |
| 9 | `npm run build && npm run test` | verify |
| 10 | Merge sprint-3.4/audit-fixes → master | git |
| 11 | Аренда нового VPS + провижининг | ops |
| 12 | Первый деплой + smoke test | ops |

---

## Верификация

1. `npm run build` — сборка без ошибок
2. `npm run test` — тесты проходят
3. После деплоя:
   - `curl https://<domain>/health` → 200
   - Открыть в браузере → клиент загружается
   - WebSocket подключение работает (начать бой)
   - Проверить логи PM2: `pm2 logs --lines 50`

---

## Ключевые файлы

| Файл | Что менять |
|------|-----------|
| `client/src/services/DuelClient.ts:70-73` | WebSocket URL через nginx |
| `server/src/meta/server.ts:6,21-45` | dotenv path + CORS |
| `server/src/index.ts:9` | dotenv path |
| `server/src/db/migrate.ts:19` | миграции ищут SQL в `__dirname/migrations` — нужно копировать в dist |
| `server/src/config/ConfigLoader.ts:21` | путь к balance.json — проверить в production layout |
