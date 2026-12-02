# Samad

CRM для застройщиков: продажи, касса, склад, стройка и квартплата в одной системе.

## Структура

```
frontend/      Next.js: лендинг, CRM (/crm), админ-панель (/crm/admin), кабинет покупателя (/lk)
backend/       NestJS API (/api), скрипты проверок в backend/scripts
packages/
  shared/      общие типы, расчёты, учебные данные — нужны и фронтенду, и бэкенду
  ui/          компоненты интерфейса фронтенда
  db/          схема Prisma и миграции базы
scripts/       общий прогон тестов, резервные копии
deploy/        сервер: nginx, systemd, инструкция по выкладке
docs/          дорожная карта, дизайн, настройка деплоя
```

## Команды

```
pnpm install
pnpm dev        # сайт
pnpm dev:api    # API
pnpm test       # все проверки на временной базе
```

Запуск на Windows без Docker и подробности — в `docs/ROADMAP.md`, выкладка — в `docs/DEPLOY_SETUP.md` и `deploy/README.md`.
