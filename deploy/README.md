# Развёртывание Samad на сервере

Один сервер Ubuntu 24.04: Postgres, API (порт 4000), веб (порт 3000), nginx с HTTPS, ночная резервная копия.
Файлы этой папки — заготовки. **Скрипты копии и восстановления проверены на рабочей базе; nginx и systemd на настоящем
сервере ещё не запускались** — первый запуск делайте по шагам и смотрите в журналы.

Везде ниже домен `samad.example.tj` и папка `/opt/samad` — замените на свои.

## Облако: Vercel (сайт) + Railway (API и база) — автовыкладка из main

Каждый пуш в `main` выкладывается сам: Railway пересобирает API и **перед запуском применяет миграции базы**, Vercel
пересобирает сайт. Настройки сборки лежат в репозитории, панели только подключают их:

- `railway.json` (корень) — сборка API, `prisma migrate deploy` перед запуском новой версии, проверка `/api/health`.
  Если миграция или проверка не прошла — новая версия не включается, работает прежняя. Пересборка только при правках
  в `apps/api`, `packages/db`, `packages/shared` и файлах зависимостей.
- `apps/web/vercel.json` — установка из корня монорепозитория, сборка `@wedom/shared` и сайта. Правки только в API
  сайт не пересобирают.

**Railway** → сервис API → Settings:
- Source: репозиторий `somoni69/Samad`, ветка `main`, Auto deploy включён, **Root Directory пустой (`/`)** — сборке нужен
  весь монорепозиторий. Config-as-code: путь `/railway.json`. Build/Start Command в панели не задавать — их задаёт файл.
- Variables: `DATABASE_URL` (из сервиса Postgres), `NODE_ENV=production`, `JWT_SECRET`, `TRUST_PROXY=1`,
  `WEB_ORIGIN=https://<домен сайта на Vercel>` (через запятую, если доменов несколько), почта, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`.

**Vercel** → Add New → Project → импорт `somoni69/Samad`:
- Root Directory: `apps/web` (Framework определится как Next.js; команды возьмутся из `apps/web/vercel.json`).
- Settings → Git: Production Branch `main`, Commit Status включён — тогда у коммита на GitHub появится вторая галочка.
- Environment Variables: `API_PROXY_URL=https://<адрес API на Railway>` (без `/api`) и `NEXT_PUBLIC_API_URL=/api` —
  браузер ходит в API через домен сайта, и cookie входа работает.

Если первая выкладка на Railway падает на миграции с `P3005` (база создавалась без истории миграций), один раз отметить
уже существующие миграции как применённые: `pnpm --filter @wedom/db exec prisma migrate resolve --applied <имя папки>`
для каждой, затем Redeploy.

## 1. Сервер

```bash
sudo timedatectl set-timezone Asia/Dushanbe
sudo apt update && sudo apt install -y nginx postgresql certbot python3-certbot-nginx git ufw
# Node 22 и pnpm
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash - && sudo apt install -y nodejs
sudo corepack enable

# Наружу открыты только сайт и SSH. Порты 3000, 4000 и 5432 снаружи недоступны.
sudo ufw allow OpenSSH && sudo ufw allow "Nginx Full" && sudo ufw enable

sudo adduser --system --group --home /opt/samad samad
```

## 2. База

```bash
sudo -u postgres psql -c "CREATE ROLE samad LOGIN PASSWORD '<пароль>' CREATEDB"
sudo -u postgres psql -c "CREATE DATABASE samad OWNER samad"
```

`CREATEDB` нужен только для проверки восстановления: она создаёт и удаляет временную базу.

## 3. Код и настройки

```bash
sudo -u samad git clone <адрес репозитория> /opt/samad
cd /opt/samad
sudo -u samad cp .env.example .env && sudo chmod 600 .env
```

В `.env` на сервере обязательно:

| Переменная | Значение |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | `postgresql://samad:<пароль>@localhost:5432/samad` |
| `JWT_SECRET` | случайная строка от 32 знаков: `openssl rand -base64 48` |
| `WEB_ORIGIN` | `https://samad.example.tj` |
| `NEXT_PUBLIC_API_URL` | `https://samad.example.tj/api` — веб читает её при сборке, поэтому она же стоит в команде `pnpm build` ниже |
| `TRUST_PROXY` | `1` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` | владелец админ-панели: `node apps/api/scripts/admin-password.mjs` |
| `MAIL_MODE` и `SMTP_*` | почта для кодов входа; в production режим `console` запрещён |
| `BACKUP_DIR` | папка копий, лучше на другом диске: `/var/backups/samad` |
| `BACKUP_MIRROR_DIR` | вторая папка **вне сервера** (см. раздел 6) |

`JWT_SECRET` после запуска не менять: им зашифрованы коды входа администраторов, все будут привязывать приложение заново.

## 4. Сборка и запуск

```bash
cd /opt/samad
sudo -u samad pnpm install --frozen-lockfile
sudo -u samad node --env-file=.env packages/db/node_modules/prisma/build/index.js migrate deploy --schema packages/db/prisma/schema.prisma
sudo -u samad node --env-file=.env packages/db/node_modules/prisma/build/index.js generate --schema packages/db/prisma/schema.prisma
sudo -u samad env NEXT_PUBLIC_API_URL=https://samad.example.tj/api pnpm build

sudo mkdir -p /var/backups/samad && sudo chown samad:samad /var/backups/samad
sudo cp deploy/systemd/samad-*.service deploy/systemd/samad-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now samad-api samad-web samad-backup.timer
curl -s http://127.0.0.1:4000/api/health      # ждём "db":true
```

Сид (`packages/db/prisma/seed.ts`) на сервере **не запускать**: он стирает базу и создаёт демо-компанию с публичным паролем.

## 5. nginx и HTTPS

```bash
sudo cp deploy/nginx/samad.conf /etc/nginx/sites-available/samad
sudo sed -i 's/samad.example.tj/<ваш домен>/g' /etc/nginx/sites-available/samad
sudo certbot certonly --nginx -d <ваш домен>
sudo ln -s /etc/nginx/sites-available/samad /etc/nginx/sites-enabled/samad
sudo nginx -t && sudo systemctl reload nginx
```

Проверка: `https://<ваш домен>/api/health` отвечает `"db":true`; в журнале API (`journalctl -u samad-api -n 50`) нет
предупреждений `NODE_ENV`, `JWT_SECRET`, `TRUST_PROXY`. Затем войти в `/crm/admin/login` и привязать приложение-аутентификатор.

## 6. Резервные копии

Каждую ночь в 03:00 `samad-backup.timer` запускает `scripts/backup.mjs`. Одна копия — папка
`samad-<дата>_<время>` с дампом базы (`db.dump`), загруженными файлами (`files/`: сканы паспортов, фасады) и `manifest.json`.
Хранятся все копии за 14 дней и первая копия каждого месяца за год (`BACKUP_KEEP_DAYS`, `BACKUP_KEEP_MONTHS`).

```bash
sudo systemctl start samad-backup            # сделать копию сейчас
journalctl -u samad-backup -n 20             # что она написала
systemctl list-timers samad-backup.timer     # когда следующая
systemctl --failed                           # не упала ли ночная
```

**Копия на том же сервере не спасает от потери сервера.** Задайте `BACKUP_MIRROR_DIR` — папку, которая физически лежит в
другом месте: смонтированный сетевой диск или облачное хранилище (например, `rclone mount` или `sshfs` на другой сервер).
Скрипт кладёт туда каждую копию и чистит старые по тем же правилам. Пока переменная пуста, скрипт каждый раз пишет об этом.

В копиях лежат паспортные данные клиентов: папки копий должны быть закрыты так же, как сама база (`chmod 700`), а
внешнее хранилище — с шифрованием.

### Проверка восстановления

```bash
sudo -u samad node --env-file=.env scripts/restore-check.mjs
```

Загружает последнюю копию во временную базу, считает строки по таблицам, сверяет файлы с манифестом и удаляет временную
базу. Рабочую базу только читает. Запускать после настройки и раз в месяц: копия, которую ни разу не восстанавливали, —
это надежда, а не копия.

### Восстановление после аварии

```bash
sudo systemctl stop samad-api samad-web
sudo -u postgres psql -c "ALTER DATABASE samad RENAME TO samad_broken"       # испорченную базу не удаляем
sudo -u postgres psql -c "CREATE DATABASE samad OWNER samad"
sudo -u samad pg_restore --no-owner --no-privileges --exit-on-error \
  --dbname=postgresql://samad:<пароль>@localhost:5432/samad /var/backups/samad/<папка копии>/db.dump
sudo -u samad cp -a /var/backups/samad/<папка копии>/files/. /opt/samad/apps/api/storage/
sudo systemctl start samad-api samad-web
```

Всё, что внесли после этой копии, потеряно: ночная копия означает потерю до суток работы. Если это много — запускайте
копию чаще (вторая строка `OnCalendar=` в `samad-backup.timer`).

## 7. Обновление версии

```bash
cd /opt/samad
sudo systemctl start samad-backup                      # копия перед обновлением
sudo -u samad git pull
sudo -u samad pnpm install --frozen-lockfile
sudo -u samad node --env-file=.env packages/db/node_modules/prisma/build/index.js migrate deploy --schema packages/db/prisma/schema.prisma
sudo -u samad node --env-file=.env packages/db/node_modules/prisma/build/index.js generate --schema packages/db/prisma/schema.prisma
sudo -u samad env NEXT_PUBLIC_API_URL=https://samad.example.tj/api pnpm build
sudo systemctl restart samad-api samad-web
curl -s http://127.0.0.1:4000/api/health
```
