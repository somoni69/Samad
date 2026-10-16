# WeDom — передача следующему агенту

Это инструкция для продолжения. Продуктовая спецификация лежит в `plan.md`. Этот файл говорит, что уже сделано и какой следующий шаг.

Не меняй визуальный язык. Он сознательно отошёл от тёмного LegoBPM и от исходного сланцево-синего в `plan.md`.

## Дизайн, который нельзя ломать

- Холст `#F4F6FA`, поверхность `#FFFFFF`, линия `#E1E6EE`, текст `#0B0D12`, вторичный `#4B5565`.
- Действие только `#2B5ED3`, наведение `#1E4BB5`, активный пункт меню `#E7EEFB` / `#1E4BB5`.
- Знак: `apps/web/src/components/brand/wordmark.tsx`. «We» синее с точкой над e, «Dom» тёмное. Не заменяй его инициалами, иконкой или другим логотипом.
- Цифры, деньги, даты, телефоны: класс `num` (JetBrains Mono). Текст интерфейса: Inter.
- Радиус 6 у кнопок, полей и панелей. Ячейки таблиц без скругления.
- Компоненты только из `@wedom/ui`: `PageHeader`, `DataTable`, `Button`, `Modal`, `TextField`, `SelectField`, `Tabs`, `KpiGrid`.
- Запрещено: `backdrop-filter`, blur, `linear-gradient`, неон, фиолетовый, стекло, emoji, новые шрифты.
- Токены: `apps/web/src/app/globals.css`. Оболочка ERP: `apps/web/src/components/shell/erp-shell.tsx`.

## Как запустить

```text
pnpm --filter @wedom/shared build
pnpm --filter @wedom/web dev
```

Сайт: http://localhost:3000. Демо-приложение: http://localhost:3000/app/today.

Вход в демо без пароля, по почте. Пример: `director@wedom.demo`. Кнопка «Выйти» внизу меню. Сброс данных: «Сбросить демо».

Порт 3000 часто уже занят этим же `next dev`. Не поднимай второй сервер, если первый жив.

## Где правда о данных

Рабочий стенд читает и пишет только память браузера:

- Состояние и действия: `packages/shared/src/demo/actions.ts` (`demoStore`).
- Начальные данные: `packages/shared/src/demo/generate.ts` (`createInitialState`).
- Расчёты: `packages/shared/src/selectors.ts`.
- Хук экранов: `apps/web/src/lib/use-demo.ts`.

После правки `packages/shared` обязательно `pnpm --filter @wedom/shared build`. Веб импортирует собранный `dist`, не исходники.

NestJS API (`apps/api`) и Prisma (`packages/db`) существуют, но веб к ним не подключён. Пока не переключай экраны на API: без запущенной PostgreSQL демо сломается.

## Этап A — сделан

Всё ниже работает в демо, без Docker.

| Задача | Где смотреть |
| --- | --- |
| Вход по почте сотрудника | `erp-shell.tsx`, `actions.login` / `logout`. Старт сессии: `sessionUserId: usr-dir` |
| Создание пользователя | `apps/web/src/app/app/users/page.tsx`, `actions.addUser` |
| Импорт помещений CSV | `apps/web/src/app/app/projects/page.tsx`, `actions.importUnits`. Сначала выбрать один блок |
| Печать договора | `apps/web/src/app/app/contracts/page.tsx` |
| Печать ПКО/РКО или журнала кассы | `apps/web/src/features/finance/cashbox-screen.tsx` |
| Печать квитанции ЖКХ | `apps/web/src/features/finance/housing-screen.tsx` |
| Печать заявки на склад | `apps/web/src/app/app/requisitions/page.tsx` |
| Общий вызов печати | `apps/web/src/features/print/open-print.ts` |
| Несколько строк накладной | `apps/web/src/app/app/invoices/page.tsx`, `actions.postInvoice({ lines })` |
| Отмена открытой заявки | `actions.cancelRequisition`. Отпущенную не отменяет |
| Карточка имущества | `apps/web/src/app/app/assets/page.tsx`, `actions.addAsset` |
| Рендер фасада и SVG-этажи | `apps/web/src/app/app/chess/page.tsx`, `chess-facade.tsx`, `actions.setFacadeImage`. Лимит 1,5 МБ |
| «Потрачено» ЖКХ из кассы | `housingSummary` в `selectors.ts`. Статья `cat-house`, сид `cash-exp-house` = 18 640 TJS |
| Бюджет стройки: план и факт | Вкладка в `reports-screen.tsx`. План: `block.plannedBudgetTjs`. Факт: проведённые расходы по `projectId`, в итоге один раз на ЖК |

Также уже были до этапа A: 11 страниц витрины, калькулятор лицензии (`annualLicenseFee`, 70 TJS, минимум 9 900, сданные = 0), все маршруты `/app/*`, шахматка (сетка, фасад, полный экран), лиды, клиенты, договоры и график рассрочки, бивалютная касса, ликвидация платежа и ордера, склад со средней ценой, Гантт, кабинет `/lk`, шесть вкладок аналитики, центр модулей и правила внутри демо.

## Этап B — следующий. База вместо памяти браузера

**Статус этапа B (15.10.2026).** Docker не нужен: локально стоит портативный PostgreSQL 16 (см. заметку «Без Docker» ниже), миграция `init` применена, сид залит, API на порту 4000 отвечает с `db:true`. Экраны веба пока на `demoStore`.

Сделано в API (все денежные поля отдаются числами через `common/plain.ts`):
- Ликвидация в одной транзакции `prisma.$transaction`, повтор даёт 409, пустая причина 400, неизвестный id 404 (`common/ledger.ts`):
  - `POST /api/payments/:id/liquidate`: сторно кассы, договор completed -> active и помещение -> installment, пересчёт графика (общая `allocate` из `@wedom/shared`), AuditLog, уведомление по правилу `payment_liquidated`.
  - `POST /api/cash/:id/liquidate`: сторно счёта и встречного счёта для transfer/exchange, AuditLog, уведомление по правилу `cash_order_liquidated`.
  - `POST /api/invoices/:id/liquidate`: возврат остатков склада по строкам (не ниже 0, как в демо), AuditLog, уведомление.
- `POST /api/payments` (проведение платежа по договору): касса, график, авто-завершение договора (помещение sold), уведомление по правилу `large_income`.
- Чтение: `GET /api/clients`, `/api/leads` (с заметками), `/api/notifications`.
- Проверено на копии базы (`pg_dump` + `pg_restore` в `wedom_test`): балансы до и после, статусы договора и помещения, график, аудит, повтор -> 409.

Авторизация API (15.10.2026):
- `POST /api/auth/login {email}` возвращает JWT (12 ч, `JWT_SECRET` из окружения) и профиль `{id,name,email,role}`. Неизвестная или неактивная почта даёт 401. `GET /api/auth/me` отдаёт профиль по токену.
- Глобальный `JwtAuthGuard` закрывает все маршруты, кроме помеченных `@Public()`: `/api/health` и `/api/auth/login`. Токен без пользователя в базе или с неактивным пользователем даёт 401.
- Ликвидации и `POST /api/payments` пишут в `liquidatedBy`, `AuditLog.actor` и `Notification.author` ФИО сотрудника, как `actorName()` в демо.
- Роли: как в демо, где `canSee` ограничивает только модули users, rules и modules (директор). В API проверка роли стоит только на `POST /api/users` (403 не директору). Остальные действия в демо роль не проверяют, новой модели прав не добавлено.
- **Вход без пароля (только email) оставлен намеренно, чтобы другие могли открыть и посмотреть публичное демо. Пароли не добавлять. Перед работой с реальными данными добавить авторизацию** (пароль или SSO, rate limit, смена `JWT_SECRET`, отзыв токенов).

Веб (только чтение, данные из API с запасным вариантом демо):
- `apps/web/src/lib/api-client.ts` (адрес из `NEXT_PUBLIC_API_URL`, по умолчанию `http://localhost:4000/api`, токен в памяти и `sessionStorage`) и `apps/web/src/lib/api-sync.ts`.
- После входа через прежнюю форму (UI не менялся) веб входит в API тем же email и, если `/api/health` вернул `db:true`, подменяет в `DemoState` клиентов, лиды, уведомления, кассу (счета, категории, операции, курсы) и платежи. Иначе работает чистый `demoStore`. В консоль пишется одна строка `[wedom] data source: ...`.
- Записи пока остаются в `demoStore`. После локальной записи, затрагивающей эти данные, экраны возвращаются на локальные данные демо до «Сбросить демо» или повторного входа. Ликвидации и `postPayment` на API не переключены намеренно: остальные экраны (договоры, помещения, график, склад) читают демо, и данные разошлись бы.
- Не проверено в браузере: порт 3000 не отвечал, `next dev` не запускался. Проверены `tsc --noEmit` и ответы API.

Веб, этап 2 (15.10.2026): к чтению добавлены проекты, блоки, помещения, договоры с графиком, склад (остатки, накладные со строками, заявки со строками), ЖКХ (начисления и заявки), пользователи и сотрудники, стройка, имущество, контрагенты, рабочие задачи и журнал аудита. Новые GET в API: `/units`, `/schedule-items`, `/employees`, `/counterparties`, `/construction`, `/tasks`, `/audit-log`, `/assets`. Деньги везде числами.
- Через API идут ликвидации платежа, кассового ордера и накладной и `postPayment`, без изменений интерфейса: после ответа API состояние перечитывается. Если API не ответил или отказал, действие применяется локально в демо.
- Локальная запись в демо переводит затронутые области (домены) на локальные данные, остальные остаются из API. Область, которую тронула локальная запись, теряет изменения, сделанные через API, до повторного входа. Кнопка «Сбросить демо» не сбрасывает базу: после неё экраны показывают чистое демо до следующего входа.
- Записи этапа 3 (15.10.2026) тоже идут через API с тем же откатом на локальное демо при отказе: `POST /api/clients` (409 при дубле телефона или паспорта), `POST /api/leads`, `POST /api/leads/:id/stage`, `POST /api/notifications/:id/read` и `/read-all`, `POST /api/units/:id/book` (409, если помещение не свободно), `POST /api/contracts` (помещение available или reserved становится installment, график по общей `buildEqualSchedule`, первый взнос в кассу, AuditLog, 409 если занято), `POST /api/cash` (income, expense, transfer, exchange с теми же правилами остатков, `balanceAfter`, уведомления о крупных суммах), `POST /api/cash/rates`, `/cash/accounts`, `/cash/categories`. Актор берётся из токена.
- Запись в API, часть 4 (15.10.2026): склад и закупки - `POST /api/warehouse/requisitions` (номер ЗС-NNN, сумма по средней цене остатка), `/requisitions/:id/issue` (остаток уменьшается, не ниже 0; 409 если не open), `/requisitions/:id/cancel` (только статус, без удаления), `POST /api/counterparties`; web `addAsset` и `postInvoice({lines})` подключены к уже существующим `POST /assets`, `POST /invoices`. ЖКХ - `POST /housing/accrue` (повтор пропускается), `/housing/charges/:id/pay` (не больше начисленного; как в demo, кассовой записи НЕТ), `/housing/requests` и `/requests/:id/close`. Зарплата и люди - `GET /payroll`, `POST /payroll/:id/pay` (расход с `acc-bank-tjs`, касса `cash-payr-<id>`, категория cat-salary, 409 при повторе), `POST /employees`, web `addUser` -> существующий `POST /users` (только директор). Всё в транзакции, AuditLog с актёром из JWT, web: действие -> API -> перечитывание, при отказе локальный fallback. Осталось: расчёт зарплатных строк (`addPayroll`/начисление периода, если есть в demo), задачи и стройка (writes), уведомления из событий, подписки на закупки; удаления финансов намеренно нет. Известное ограничение: локальная запись в домене теряет серверные правки этого домена до перелогина.
- Запись в API, часть 5 (15.10.2026): задачи - `POST /api/tasks`, `/tasks/:id/toggle` (новая задача на сегодня, исполнитель emp-dir, в списке первой); стройка - `POST /api/construction/:id/progress` (0..100, готовность блока = среднее по этапам, текущий этап); структура - `POST /api/projects`, `/projects/:id/blocks`, `/projects/blocks/:id/verify|show-progress|planned-budget|facade`, `POST /api/units` (addUnit), web `importUnits` -> существующий `POST /units/import` (счётчики added/skipped считаются в web до ответа API); фасад - data URL до 1,5 МБ (больше - 400 с текстом demo), лимит JSON в `main.ts` поднят до 2 МБ; настройки - `GET /api/settings` (модули, правила, шаблоны), `POST /settings/modules/:key`, `/settings/rules/:id` (active и/или thresholdUsd; модули и правила только директор, как canSee), `POST /settings/sms-templates` (только хранение текста, ничего не отправляется). Всё транзакционно с AuditLog от актёра из JWT; web: действие -> API -> перечитывание, при отказе локальный fallback. Уведомления по правилам сверены с demo: большие приход/расход, ликвидации платежа, кассы и накладной уже совпадали; добавлено `verifyBlock` (не критичное, не по правилу). Не маршрутизируются в API (намеренно или не нужно): `setRole` (переключатель роли в интерфейсе), `loginPortal`, `logoutPortal`, `closePortalSession` (кабинет клиента /lk, модель PortalSession есть, API нет), `login/logout/reset` обрабатываются слоем синхронизации. Осталось: портал клиента через API, реальные уведомления WhatsApp/Telegram/SMS (Этап C), Redis/BullMQ, MinIO для фасадов вместо data URL в БД, DOCX/PDF.
- Этап C, шаг 1 (15.10.2026): кабинет покупателя `/lk` через API. `POST /api/portal/login` {phone} (без пароля, по решению пользователя; правила demo: 9+ цифр, номер уникален, кабинет активен; создаёт или обновляет PortalSession), `GET /api/portal/me` - только данные этого покупателя (его договоры, график, платежи, его помещения с блоком и проектом, квартплата по его помещениям). Токен покупателя подписан другим секретом (`JWT_SECRET:portal`, claim `typ=portal`, 12 ч): он не проходит на staff-эндпоинтах, а staff-токен не проходит на `/portal/me`; после `closePortalSession` старый токен перестаёт работать. Внутренние поля не отдаются (менеджер, курсы, кто отменил платёж, бюджет, фасад; ход строительства только если у блока включён showProgressToBuyers). Для сотрудников: `GET /portal/sessions` и `POST /portal/sessions/:clientId/close` (портал выключается, сессия удаляется, AuditLog). Web: отдельная сессия `lib/portal-session.ts` (токен в sessionStorage `wedom.portal.token`), `/lk` рисует тот же `BuyerCabinet`, данные из `/portal/me`; если API недоступен - прежний demo-вход; страница сотрудников `client-portal` читает сессии из API, `closePortalSession` идёт в API. Осталось по Этапу C: Redis/BullMQ и реальные уведомления WhatsApp/Telegram/SMS (не имитируем), MinIO для фасадов, DOCX/PDF. Redis и MinIO без Docker и прав администратора здесь не ставились: пока не нужны ни одной функции.
- Этап C, шаг 2 (16.10.2026): уведомления в приложении через API. Миграция `20261016100000_notification_targets`: у `Notification` появились `audience` (массив: `all`, `role:<роль>`, `user:<id>`) и `dedupeKey` (уникальный), новая таблица `NotificationRead` (прочитано по пользователям). `GET /api/notifications` отдаёт только то, что адресовано пользователю, с его личным `read`; `GET /notifications/unread-count` ({unread, critical}); `POST /notifications/:id/read` и `/read-all` отмечают только для себя (чужое уведомление - 404). События: платёж получен (директор, бухгалтер, менеджер договора), создан договор (директор, руководитель продаж, менеджер договора), назначена задача (исполнитель, если это не автор; `assigneeId` в `POST /tasks`, в интерфейсе пока не задаётся), просрочка рассрочки (директор, бухгалтер, руководитель продаж, менеджер; по одному уведомлению на активный договор, ключ `overdue:<договор>:<первая просроченная строка>`, учитывает правило installment_overdue). Планировщик - внутри API без Redis: скан через 5 с после старта и каждые 10 минут (отключается `OVERDUE_SCAN=off`), повторный скан ничего не дублирует; ручной запуск `POST /notifications/scan-overdue` (только директор). В web список уведомлений обновляется раз в 30 с, пока вкладка видна. Уведомлений WhatsApp/Telegram/SMS нет и не имитируются.
- Этап C, шаги 3-4 (16.10.2026): файлы фасадов на диске вместо data URL (коммит a8887db), PDF/DOCX форм через API, восстановление данных API после перезагрузки страницы. Подробности в списке Этапа C ниже. Этап C закрыт в части, не требующей Redis, Docker, прав администратора и внешних шлюзов.
- Перезагрузка страницы (исправлено в Этапе C, шаг 4): токен вкладки хранится в sessionStorage, после загрузки страницы данные API подтягиваются снова. Токен живёт до закрытия вкладки или «Выйти»; после закрытия вкладки нужен новый вход.
- **Перезапуск после перезагрузки Windows (Postgres, API и web сами не стартуют), из корня репозитория:**
  1. Postgres: `.pgdata-tools\pgsql\bin\pg_ctl -D .pgdata-tools\data -l .pgdata-tools\pg.log start` (команда может не вернуть управление, сервер при этом поднят; проверка `.pgdata-tools\pgsql\bin\pg_isready -h localhost`).
  2. Сборка: `pnpm --filter @wedom/shared build`, `pnpm --filter @wedom/db build`, `pnpm --filter @wedom/api build`. В PowerShell может понадобиться `$env:Path += ";" + (npm prefix -g)`.
  3. API: `node apps\api\dist\main.js` (порт 4000, `DATABASE_URL` из `.env`; поднимается до ~10 с), проверка `http://localhost:4000/api/health` -> `db:true`. Необязательные переменные: `API_PORT`, `FILES_DIR` (папка файлов, по умолчанию `apps/api/storage`), `OVERDUE_SCAN=off` (выключить сканер просрочек).
  4. Web (production): `pnpm --filter @wedom/web build`, затем `pnpm --filter @wedom/web start` (порт 3000). Для разработки `pnpm --filter @wedom/web dev`, но не вместе с `start` (общая папка `.next`).
  5. Вход: `director@wedom.demo`, без пароля (так оставлено по решению владельца).
  6. Бэкап перед разрушительными шагами (сид стирает базу): `.pgdata-tools\pgsql\bin\pg_dump -U wedom -h localhost -Fc -f .pgdata-tools\backups\<имя>.dump wedom`. Файлы фасадов лежат в `apps/api/storage/facades` (в `.gitignore`), их тоже нужно копировать вместе с дампом.
- **Скорость (15.10.2026): для ручного тестирования запускать production, не dev.** `pnpm --filter @wedom/web build` (около 20-30 с), затем `pnpm --filter @wedom/web start` (порт 3000). Замеры в headless Edge: переход между страницами 25-65 мс против 350-730 мс в dev (холодный) и 55-245 мс (прогретый); первая загрузка /app/today 140 мс против 2000 мс. `next dev` и `next start` делят папку `.next`: после dev перед start нужен новый build. API: 19 GET при гидратации занимают 33-52 мс суммарно, `structuredClone` состояния demo 2,5 мс, поэтому они не узкое место; анимации в проекте уже только opacity/transform до 180 мс и с reduced-motion.
- Особенности: `addClient` и `createContract` в веб-обёртке отвечают сразу (проверка дубля по данным экрана; id договора `ct-new-<id помещения>`), реальный результат приходит после перечитывания. У лида нет API для заметок, потому что в демо нет такого действия.
- Состояние на конец Этапа C: на демо и локально остаются только действия без API (`setRole`, `loginPortal` и аналогичные сессионные, `closePortalSession` и `login/logout/reset`); все данные читаются и пишутся через API, а при недоступном API web молча остаётся на `demoStore`.
- Проверено: вход, чтение 25 наборов данных, ликвидация платежа, платежа по договору, ордера и накладной на копии базы (скриптом, без браузера), `tsc`, ответы страниц `next dev` (200). В браузере не проверено.

Что ещё важно помнить (актуально на конец Этапа C):
- Вход без пароля (демо), перед продакшеном его нужно заменить на настоящий пароль и политику токенов.
- Сид стирает всю базу: перед ним всегда делать `pg_dump`.

1. Поставить Docker и из корня репозитория выполнить `docker compose up -d`. Поднимутся PostgreSQL 16, Redis 7 и MinIO. Учётные данные локальные, они в `docker-compose.yml` и `.env.example`: `postgresql://wedom:wedom@localhost:5432/wedom`.
2. Применить схему. В `packages/db/prisma/schema.prisma` уже есть `Block.plannedBudgetTjs` и `Block.facadeImageUrl`. Команды: `pnpm --filter @wedom/db generate`, затем миграция Prisma (`migrate dev` или `db push`). Не переименовывай существующие колонки.
3. Прогнать сид: `pnpm --filter @wedom/db exec prisma db seed`. Сид читает `createInitialState()`. Поле `sessionUserId` в базу не пишется, это только сессия браузера. Если сид падает на новых полях, дополни маппинг в `packages/db/prisma/seed.ts`, не выкидывай уже записанные коллекции.
**Без Docker (проверено на Windows):** портативный PostgreSQL 16.4 (zip с бинарниками EDB) распакован в `.pgdata-tools/pgsql` (в `.gitignore`). Первый раз: `initdb -D .pgdata-tools/data -U postgres -A scram-sha-256 -E UTF8 --locale=C --pwfile=<файл с паролем>`, затем запуск `pgsql/bin/pg_ctl -D .pgdata-tools/data -l .pgdata-tools/pg.log start`, затем в `psql -U postgres` создать роль и базу: `CREATE ROLE wedom LOGIN PASSWORD 'wedom' CREATEDB; CREATE DATABASE wedom OWNER wedom;`. Дальше всё как в шагах 2-4 (`prisma migrate dev --name init`, сид, API). Redis и MinIO на этапе B не нужны.
4. Сначала собрать пакет БД: `pnpm --filter @wedom/db build` (иначе `apps/api` не найдёт `@wedom/db`; `pnpm dev:api` делает это сам). Нужен `packages/db/.env` с `DATABASE_URL` (копия `.env.example`), иначе Prisma CLI не увидит базу. Запустить API: `pnpm --filter @wedom/api dev`, порт 4000, префикс `/api`. Сборка уже проходила: `pnpm --filter @wedom/api build`.
5. Только после живого `GET /api/health` переключать веб с `demoStore` на API. Делай это одним слоем доступа, например `apps/web/src/lib/use-demo.ts`, чтобы экраны не переписывать по одному. Пока API недоступен, оставляй память браузера.
6. Сохрани демо-вход без пароля для стенда: почта из сида по-прежнему открывает сессию. Настоящий пароль и JWT можно добавить вторым шагом, не ломая «Открыть демо».

Уже существующие ручки API, их не надо писать заново:

- `GET /api/health`
- `GET /api/projects`, `GET /api/projects/:id/units`
- `GET /api/contracts`, `GET /api/contracts/:id`
- `GET /api/payments`, `POST /api/payments/:id/liquidate` с `{ reason }`
- `GET /api/cash`, `POST /api/cash/:id/liquidate`
- `GET /api/warehouse`, `GET /api/housing`, `GET /api/reports/summary`
- `GET /api/users`, `POST /api/users` (дубль почты = 409)
- `POST /api/assets`
- `POST /api/units/import` с `{ added, skipped }`
- `POST /api/invoices` со строками `lines`

Ликвидация в API помечает статус и не делает `DELETE`. На вебе то же правило: ордер остаётся в журнале.

## Этап C — после базы. Не имитировать

Пока Redis не запущен, не пиши код, который притворяется, что WhatsApp или Telegram уже ушли.

- Очередь BullMQ на Redis: не сделана (Redis без Docker и администратора не ставится). Вместо неё встроенный планировщик внутри API (скан просрочек, шаг 2). При появлении Redis правила (ликвидация платежа/ордера, крупный расход/приход) можно перенести в очередь.
- Доставка директору в приложение уже есть (`notifications`). Каналы WhatsApp, Telegram и SMS подключать только с реальным шлюзом. Шаблоны SMS уже в `/app/sms`, переменные `{client_name}`, `{amount}`, `{due_date}`, `{contract_num}`, `{lk_url}`.
- Файлы фасада: сделано без MinIO (Этап C, шаг 3): файлы png/jpg/webp в `FILES_DIR/facades`, в БД относительный URL `/files/facades/<случайное имя>`, раздача публичная по неугадываемому имени (тег `<img>` не умеет Authorization), загрузка и замена только по токену. При старте API старые data URL из БД переносятся в файлы (svg остаётся как есть). Сканы договоров пока не реализованы. MinIO имеет смысл при нескольких серверах API.
- Печатные формы (Этап C, шаг 3): `GET /api/documents/:kind/:id?format=pdf|docx`, kind = `contract`, `cash` (ПКО/РКО), `receipt` (квитанция ЖКХ), `requisition`; только по токену сотрудника. PDF строится `pdfkit` со шрифтом DejaVu (кириллица), DOCX библиотекой `docx`, данные берутся из БД. Существующие кнопки печати открывают PDF с сервера, если API включён, иначе прежнюю HTML-форму. DOCX доступен по адресу с `?format=docx` (отдельной кнопки нет, чтобы не менять дизайн). Журнал кассы по-прежнему печатается HTML. Свой шаблон застройщика (Docxtemplater/ExcelJS) не подключался: шаблона нет.
- Не сделано сознательно: WhatsApp, Telegram, SMS (нет реального шлюза, не имитируются), письма как внешний канал (нет настроенного SMTP), Redis/BullMQ, MinIO.
- Фасад остаётся картинкой плюс SVG. Отдельный 3D-движок не нужен и в план не входит.

## Чего не делать

- Не переписывать оболочку, токены и знак.
- Не подключать экраны к API до живой базы.
- Не удалять строки кассы, платежей и накладных. Только статус `liquidated` и сторно.
- Не ставить второй `next dev`, если 3000 занят.
- `plan.md` обрывается на полуфразе этапа 6. Калькулятор лицензии и 11 страниц витрины уже есть. Не дописывай выдуманный хвост плана как будто он был в файле.
