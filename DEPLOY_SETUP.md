# Samad: включить автовыкладку (Vercel + Railway)

Для того, у кого доступы к Vercel и Railway. Займёт 10–15 минут, код менять не нужно.

## Что сейчас не так (проверено 2026-11-30)

- **Сайт `https://samad-crm.vercel.app` отдаёт версию примерно трёхдневной давности.** Заголовок `Age: 282896`,
  сегодняшних правок в CSS нет. Пуши в `main` до Vercel не доходят: у коммитов на GitHub нет проверки от Vercel,
  только `samad - api` (Railway) и `Tests`.
- **Railway выкладывал API без миграций базы.** Сервис запускался `node dist/main.js` без `prisma migrate deploy`, поэтому
  изменения схемы (новые колонки, индексы) на боевую базу не попадали.
- Прокси сайта в API уже работает: `https://samad-crm.vercel.app/api/health` → `{"ok":true,"db":true}`.

Чтобы выкладка шла сама, в репозиторий добавлены два файла с настройками (коммит `9ff8521`):

| Файл | Что делает |
| --- | --- |
| `railway.json` (корень репозитория) | Собирает API из монорепозитория, **перед запуском новой версии выполняет `prisma migrate deploy`**, проверяет `/api/health`. Если миграция или проверка не прошли, остаётся работать старая версия. Пересобирает только при правках в `apps/api`, `packages/db`, `packages/shared` и файлах зависимостей. |
| `apps/web/vercel.json` | Ставит зависимости из корня монорепозитория (pnpm), собирает `@wedom/shared` и сайт. Если правка касается только API, сайт не пересобирается. |

## 1. Railway: сервис API (`api-production-5ce82752.up.railway.app`)

Settings:

1. **Source:** репозиторий `somoni69/Samad`, ветка `main`, *Auto deploy when pushed* включён.
2. **Root Directory оставить пустым (`/`).** Сборке нужен весь монорепозиторий: `apps/api` зависит от `packages/db` и `packages/shared`.
3. **Config-as-code → Railway Config File:** `/railway.json`.
4. **Build Command и Custom Start Command в панели очистить.** Их задаёт `railway.json`, иначе значения из панели будут путать.
   Если в панели будет написано «The value is set in /railway.json», значит, файл подхватился.
5. **Variables** (проверить, что есть):
   - `DATABASE_URL`: ссылка на сервис Postgres;
   - `NODE_ENV=production`;
   - `JWT_SECRET`: не короче 32 знаков, **не менять** (иначе всех разлогинит);
   - `TRUST_PROXY=1`;
   - `WEB_ORIGIN=https://samad-crm.vercel.app`. Если есть свой домен, перечислить через запятую, первым основной;
     с него строятся ссылки в письмах;
   - почта (`MAIL_MODE`, ключ отправки), `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`: как сейчас.
6. **Deployments → Redeploy** последнего коммита. В логе выкладки должен быть шаг *Pre-deploy* с
   `prisma migrate deploy` и строкой `All migrations have been successfully applied` или `No pending migrations to apply`.

**Если Pre-deploy упал с ошибкой `P3005`** («The database schema is not empty»): боевая база когда-то создавалась без
истории миграций. Один раз отметить миграции, которые в базе уже есть, как применённые. Это делается в Railway → сервис →
Console (или локально с `DATABASE_URL` боевой базы), для каждой папки из `packages/db/prisma/migrations`, которая уже
отражена в базе:

```bash
pnpm --filter @wedom/db exec prisma migrate resolve --applied 20261128120000_rate_sell_precision
```

Затем Redeploy. Если непонятно, какие миграции уже в базе, выполните `prisma migrate status` и пришлите вывод, разберём.

## 2. Vercel: проект сайта (`samad-crm.vercel.app`)

Settings:

1. **Git → Connected Git Repository:** `somoni69/Samad`. Если подключён другой репозиторий или ничего, нажать Connect.
   Если у учётки Vercel нет доступа к `somoni69/Samad`, владелец репозитория должен выдать доступ приложению Vercel
   на GitHub (Settings → Integrations → Vercel → Repository access).
2. **Git → Production Branch:** `main`. **Commit Status** включён: тогда у коммитов на GitHub появится проверка от Vercel.
3. **Build and Deployment → Root Directory:** `apps/web`. Включить *Include files outside the root directory in the Build Step*.
   Framework Preset: Next.js. Install и Build Command оставить пустыми (Override выключен): их задаёт `apps/web/vercel.json`.
   Node.js Version: 22.x.
4. **Environment Variables** (Production и Preview):
   - `API_PROXY_URL=https://api-production-5ce82752.up.railway.app` (без `/api` в конце);
   - `NEXT_PUBLIC_API_URL=/api`.

   Браузер ходит в API через домен сайта, поэтому cookie входа работает. После изменения переменных нужен Redeploy.
5. **Deployments → Redeploy** последнего коммита `main`, **без** галочки *Use existing Build Cache*.

## 3. Проверка

```bash
# API и миграции
curl https://api-production-5ce82752.up.railway.app/api/health    # {"ok":true,"db":true,...}

# Сайт свежий: Age должен быть маленьким (секунды или минуты), а не сотни тысяч
curl -sI https://samad-crm.vercel.app/crm/login | grep -i "^age"

# Прокси сайта в API
curl https://samad-crm.vercel.app/api/health                       # тот же ответ, что у API
```

- На GitHub у следующего коммита в `main` должны быть **три** галочки: `Tests`, `samad - api` (Railway) и Vercel.
- В браузере: войти на `https://samad-crm.vercel.app/crm/login`, на телефоне открыть «+ Новый клиент». Окно
  должно открыться на весь экран: это одна из сегодняшних правок, по ней видно, что версия новая.

Дальше любой пуш в `main` выкладывается сам: сайт на Vercel, API и миграции базы на Railway.
