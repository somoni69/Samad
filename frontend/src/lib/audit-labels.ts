import { formatMoney, periodLabel, type AppState } from "@wedom/shared";

/**
 * Журнал действий хранит технические ключи (`sign_in`, `delete_lead`) и id записей. Директору они ничего не говорят:
 * здесь они превращаются в слова. Неизвестный ключ не ломает экран, а показывается по слогам («Update foo»).
 */
const ACTION_LABEL: Record<string, string> = {
  sign_in: "Вход",
  sign_in_code: "Вход по коду из письма",
  sign_in_sms: "Вход по коду из SMS",
  sign_in_google: "Вход через Google",
  sign_out: "Выход",
  sign_out_session: "Завершение сессии",
  sign_out_other_sessions: "Завершение остальных сессий",
  change_password: "Смена пароля",
  reset_password: "Сброс пароля",
  register_company: "Регистрация компании",
  update_tenant: "Изменение данных компании",
  update_licence: "Изменение лицензии",
  invite_user: "Приглашение сотрудника",
  invite_accept: "Принятие приглашения",
  add_user: "Новый пользователь",
  update_user: "Изменение пользователя",
  delete_user: "Удаление пользователя",
  add_employee: "Новый сотрудник",
  update_employee: "Изменение сотрудника",
  delete_employee: "Удаление сотрудника",
  add_project: "Новый ЖК",
  update_project: "Изменение ЖК",
  delete_project: "Удаление ЖК",
  add_block: "Новый блок",
  update_block: "Изменение блока",
  delete_block: "Удаление блока",
  verify_block: "Проверка графика блока",
  commission_block: "Сдача блока",
  set_facade_image: "Загрузка фасада",
  set_facade_fit: "Калибровка фасада",
  set_foreman: "Назначение ответственного",
  set_planned_budget: "Плановый бюджет блока",
  set_show_progress: "Показ хода покупателям",
  add_unit: "Новое помещение",
  update_unit: "Изменение помещения",
  book_unit: "Бронь помещения",
  release_unit: "Снятие брони",
  delete_unit: "Удаление помещения",
  create_contract: "Новый договор",
  terminate_contract: "Расторжение договора",
  refund_contract: "Возврат покупателю",
  post_payment: "Приём платежа",
  update_payment: "Изменение платежа",
  liquidate_payment: "Ликвидация платежа",
  post_cash: "Кассовый ордер",
  liquidate_cash: "Ликвидация ордера",
  update_cash: "Изменение ордера",
  post_invoice: "Приход по накладной",
  liquidate_invoice: "Ликвидация накладной",
  update_invoice: "Изменение накладной",
  add_account: "Новый счёт",
  update_account: "Изменение счёта",
  delete_account: "Удаление счёта",
  add_category: "Новая статья",
  update_category: "Изменение статьи",
  delete_category: "Удаление статьи",
  exchange_rate: "Новый курс валют",
  update_rate: "Изменение курса",
  delete_rate: "Удаление курса",
  update_counterparty: "Изменение контрагента",
  delete_counterparty: "Удаление контрагента",
  add_stock: "Новая позиция склада",
  update_stock: "Изменение позиции склада",
  delete_stock: "Удаление позиции склада",
  create_requisition: "Новая заявка на склад",
  issue_requisition: "Отпуск по заявке",
  cancel_requisition: "Отмена заявки",
  update_requisition: "Изменение заявки",
  delete_requisition: "Удаление заявки",
  add_asset: "Новое имущество",
  update_asset: "Изменение имущества",
  delete_asset: "Удаление имущества",
  accrue_payroll: "Начисление ведомости",
  adjust_payroll: "Корректировка ведомости",
  pay_payroll: "Выплата зарплаты",
  delete_payroll: "Удаление строки ведомости",
  accrue_housing: "Начисление квартплаты",
  pay_housing: "Оплата квартплаты",
  update_housing_charge: "Изменение начисления",
  delete_housing_charge: "Удаление начисления",
  update_housing_request: "Изменение заявки жильцов",
  delete_housing_request: "Удаление заявки жильцов",
  create_housing_request: "Новая заявка жильца",
  close_housing_request: "Заявка жильца закрыта",
  add_lead: "Новый лид",
  move_lead: "Смена этапа лида",
  update_lead: "Изменение лида",
  add_lead_note: "Заметка по лиду",
  delete_lead: "Удаление лида",
  add_client: "Новый клиент",
  update_client: "Изменение клиента",
  delete_client: "Удаление клиента",
  issue_portal_access: "Доступ в кабинет покупателя",
  close_portal_session: "Закрытие сессии кабинета",
  add_task: "Новая задача",
  edit_task: "Изменение задачи",
  move_task: "Перенос задачи",
  assign_task: "Назначение задачи",
  toggle_task: "Отметка задачи",
  delete_task: "Удаление задачи",
  add_work: "Новая работа графика",
  update_work: "Изменение работы графика",
  move_work: "Перенос работы графика",
  delete_work: "Удаление работы графика",
  update_construction: "Изменение работы графика",
  add_typical_schedule: "Типовой график",
  add_sms_template: "Новый шаблон SMS",
  update_sms_template: "Изменение шаблона SMS",
  delete_sms_template: "Удаление шаблона SMS",
  toggle_module: "Переключение модуля",
  toggle_rule: "Переключение правила",
  set_rule_threshold: "Порог правила",
  add_record: "Новая запись",
  update_record: "Изменение записи",
};

const ENTITY_LABEL: Record<string, string> = {
  user: "Пользователь",
  employee: "Сотрудник",
  tenant: "Компания",
  project: "ЖК",
  block: "Блок",
  unit: "Помещение",
  contract: "Договор",
  payment: "Платёж",
  cash: "Ордер",
  invoice: "Накладная",
  account: "Счёт",
  category: "Статья",
  rate: "Курс",
  counterparty: "Контрагент",
  stock: "Склад",
  requisition: "Заявка на склад",
  asset: "Имущество",
  payroll: "Ведомость",
  housing: "Квартплата",
  lead: "Лид",
  client: "Клиент",
  task: "Задача",
  task_meta: "Данные задачи",
  construction: "График стройки",
  sms_template: "Шаблон SMS",
  module: "Модуль",
  rule: "Правило",
  permissions: "Права ролей",
  online_payment: "Онлайн-платёж",
  campaign: "Рассылка",
  link: "Ссылка",
};

/** «update_foo_bar» → «Update foo bar»: запасной вариант для ключа, которого нет в словаре. */
function humanize(key: string): string {
  const text = key.replace(/_/g, " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "—";
}

export function auditActionLabel(action: string): string {
  return ACTION_LABEL[action] ?? humanize(action);
}

export function auditEntityLabel(entity: string): string {
  return ENTITY_LABEL[entity] ?? humanize(entity);
}

/** Хвост длинного id (`ld-5f493d6a-3eb8-…` → `…a8eca`): целиком он в подсказке. */
export function shortId(id: string): string {
  return id.length > 14 ? `…${id.slice(-6)}` : id;
}

/** Человеческое имя записи по её id: ФИО, номер, название. Нет такой записи (удалена) — `null`. */
export function auditEntityName(state: AppState, entity: string, id: string): string | null {
  const byId = <T extends { id: string }>(rows: T[]) => rows.find((row) => row.id === id);
  switch (entity) {
    case "user": {
      const user = byId(state.users);
      if (!user) return null;
      return state.employees.find((employee) => employee.id === user.employeeId)?.fullName ?? user.email;
    }
    case "employee":
      return byId(state.employees)?.fullName ?? null;
    case "client":
      return byId(state.clients)?.fullName ?? null;
    case "lead":
      return byId(state.leads)?.clientName ?? null;
    case "project":
      return byId(state.projects)?.name ?? null;
    case "block":
      return byId(state.blocks)?.name ?? null;
    case "unit":
      return byId(state.units)?.unitNumber ?? null;
    case "contract":
      return byId(state.contracts)?.number ?? null;
    case "cash":
      return byId(state.cashTx)?.number ?? null;
    case "invoice":
      return byId(state.invoices)?.number ?? null;
    case "requisition":
      return byId(state.requisitions)?.number ?? null;
    case "account":
      return byId(state.accounts)?.name ?? null;
    case "category":
      return byId(state.categories)?.name ?? null;
    case "counterparty":
      return byId(state.counterparties)?.name ?? null;
    case "asset":
      return byId(state.assets)?.name ?? null;
    case "task":
      return byId(state.tasks)?.title ?? null;
    case "stock":
      return byId(state.stocks)?.material ?? null;
    case "construction":
      return byId(state.construction)?.stageName ?? null;
    case "payment": {
      const payment = byId(state.payments);
      if (!payment) return null;
      const contract = state.contracts.find((row) => row.id === payment.contractId);
      return contract ? `${contract.number} · ${formatMoney(payment.amount, payment.currency)}` : formatMoney(payment.amount, payment.currency);
    }
    case "sms_template":
      return byId(state.smsTemplates)?.name ?? null;
    case "payroll": {
      const row = byId(state.payroll);
      if (!row) return null;
      const who = state.employees.find((employee) => employee.id === row.employeeId)?.fullName ?? row.employeeName;
      return [who, periodLabel(row.period)].filter(Boolean).join(" · ") || null;
    }
    default:
      return null;
  }
}
