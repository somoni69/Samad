"use client";

import { useEffect, useRef, useState } from "react";
import { MODULES, NAV_GROUPS } from "@wedom/shared";
import { Icon, type IconName } from "@/features/marketing/frame";

const MODULE_ICON: Record<string, IconName> = {
  notifications: "chat",
  today: "bars",
  leads: "users",
  clients: "users",
  income: "wallet",
  contracts: "doc",
  chess: "grid",
  "client-portal": "phone",
  warehouse: "box",
  requisitions: "box",
  invoices: "doc",
  schedule: "chart",
  cashbox: "wallet",
  payroll: "table",
  receipts: "wallet",
  expenses: "wallet",
  assets: "box",
  payables: "doc",
  debts: "doc",
  housing: "receipt",
  reports: "chart",
  projects: "building",
  employees: "users",
  counterparties: "users",
  accounts: "wallet",
  categories: "table",
  users: "lock",
  exchangerates: "tag",
  sms: "send",
  modules: "layers",
  rules: "shield",
  assistant: "chat",
};

const NOTES: Record<string, string> = {
  notifications: "Лента событий: ликвидация платежа или ордера, крупный приход и расход, просрочка рассрочки, задача. Директору приходят только события по включённым правилам, непрочитанные видны числом у колокольчика.",
  today: "Канбан по срокам: просрочено, сегодня, завтра, на этой неделе. Сюда сами приходят напоминания о платежах по договорам, заявки жильцов и сроки графика стройки. В карточке дела есть телефон клиента и кнопки звонка и WhatsApp.",
  leads: "Воронка канбаном: новая, в работе, показ, бронь, договор. На карточке источник, бюджет и менеджер, история комментариев и дата следующего контакта. Вкладки отчёта, рассылок и ссылок рядом.",
  clients: "Реестр покупателей: паспорт, ИНН, адрес, телефоны с кнопками звонка и WhatsApp. Дубль ловится по номеру телефона и паспорту до сохранения. К карточке крепятся сканы документов.",
  income: "Журнал взносов по договорам: первоначальный, рассрочка, полная оплата, бронь. Печать ПКО, экспорт в Excel, ликвидация с обязательной причиной и уведомлением директору.",
  contracts: "Главный рабочий экран продаж: сумма, оплачено, отклонение от графика, долг и ближайший платёж по каждому договору. График строится равными долями или вручную, договор печатается по шаблону.",
  chess: "Сетка по этажам, интерактивный фасад с подсветкой этажа и презентация во весь экран для зала продаж. Из свободной ячейки оформляются бронь и договор: объект заперт за сделкой.",
  "client-portal": "Ссылка и QR для покупателя, контроль открытых сессий и задвоенных номеров. Кабинет открывается по телефону из договора, чужие договоры туда не попадают.",
  warehouse: "Остатки материалов по каждому объекту в средней цене. Суммы стоят в обеих валютах, внизу закреплена строка Итого по всему складу.",
  requisitions: "Списание на блок, перемещение между объектами и запрос на закупку. Печатается требованием-накладной, открытую заявку можно отменить, отпущенную нет.",
  invoices: "Оприходование от поставщика в долг или с оплатой. Несколько позиций в одной накладной: после проведения склад пересчитывается, поставщик попадает в кредиторку.",
  schedule: "Этапы блока на шкале: готовность в процентах, текущий этап, плановая сдача и отставание в днях. Прораб отмечает актуальность одной кнопкой, ход стройки можно открыть покупателю.",
  cashbox: "Приход, расход, обмен доллара и сомони по курсу сделки, перевод между кассой, сейфом и банком. Остаток счёта виден после каждой операции, ордера и журнал печатаются.",
  payroll: "Ведомость по сотрудникам: оклад, премия с продаж, аванс и удержание. Выплата проводится расходом по расчётному счёту и не исчезает из журнала кассы.",
  receipts: "Все поступления компании: взносы покупателей, прочие приходы, займы учредителей, возвраты подотчётных сумм. Разбивка по статьям, объектам и валютам.",
  expenses: "Все затраты с разбивкой по объектам и статьям: материалы, подрядные работы, техника, маркетинг, аренда, налоги. Из расходов собирается себестоимость метра.",
  assets: "Основные средства и техника: инвентарный номер, ответственное лицо, текущая локация, балансовая стоимость и износ.",
  payables: "Мы должны: неоплаченные накладные, подрядчики и займы. По контрагенту печатается акт сверки за месяц.",
  debts: "Нам должны: покупатели с просрочкой графика, подотчётные лица, авансированные подрядчики. Дни просрочки и сумма к оплате стоят в строке.",
  housing: "Начисление по квадратному метру для сданного дома, оплата садится в ту же строку, из неё печатается квитанция. Заявки жильцов идут отдельным списком.",
  reports: "Шесть разрезов для директора: объекты, движение денег по месяцам, взаиморасчёты, склад и активы, план-факт стройки и прогноз поступлений по графикам рассрочки. Валюта отчёта переключается одним кликом.",
  projects: "Конструктор фонда: ЖК, блок, подъезд, этаж, помещение. Импорт шахматки из CSV, загрузка рендера фасада и поэтажных планов, цена за метр и статус.",
  employees: "Кадровый справочник: отдел, телефон, оклад, процент с продаж и статус работы. Из сотрудников заводятся учётные записи.",
  counterparties: "Поставщики бетона и арматуры, субподрядчики и сервисные организации с контактами, специализацией и сверкой взаиморасчётов.",
  accounts: "Точки хранения денег: кассы офисов, сейф руководителя, расчётные счета и эквайринг. У каждого счёта своя валюта и свой кассир.",
  categories: "Дерево статей прихода и расхода: прямые стройрасходы, косвенные, коммерческие, административные. Из категорий собирается отчёт ДДС.",
  users: "Учётные записи и восемь ролей: директор, бухгалтер, кассир, РОП, менеджер, снабженец, кладовщик, прораб, управляющий. Матрица прав по разделам и действиям.",
  exchangerates: "Журнал внутренних курсов компании: покупка и продажа с фиксацией даты. Поздняя запись не пересчитывает старые проводки и графики.",
  sms: "Шаблоны сообщений с переменными: имя, сумма, дата, номер договора, ссылка в кабинет. Напоминание за три дня, просрочка, подтверждение оплаты, приглашение в кабинет.",
  modules: "Директор включает и прячет разделы под специфику компании. Меню сотрудников перестраивается сразу, цена лицензии от набора разделов не меняется.",
  rules: "Финансовый радар директора: ликвидация платежа или ордера, крупный приход и расход с порогом, просрочка рассрочки. Уведомление приходит в приложение, порог задаётся здесь же.",
  assistant: "Пять шагов запуска компании: импорт шахматки, касса и курс, первый договор, правила директора, кабинет покупателя. Открыт прямо в демо.",
};

/**
 * Окно программы: слева меню как в самом продукте, справа живой раздел демо в iframe.
 * Выбор в меню меняет раздел, ссылка «во весь экран» открывает его на отдельной странице.
 */
export function ModuleExplorer() {
  const [selected, setSelected] = useState("chess");
  const navRef = useRef<HTMLElement | null>(null);
  const current = MODULES.find((item) => item.key === selected) ?? MODULES[0];
  const note = NOTES[current.key] ?? "";

  useEffect(() => {
    const box = navRef.current;
    if (!box) return;
    const copies = box.querySelectorAll<HTMLElement>(`[data-key="${selected}"]`);
    const el = Array.from(copies).find((it) => it.getClientRects().length > 0);
    if (!el) return;
    const strip = el.closest<HTMLElement>("[data-strip]");
    const scrollBox = strip ?? box;
    const sb = scrollBox.getBoundingClientRect();
    const eb = el.getBoundingClientRect();
    const hidden = strip ? eb.left < sb.left + 1 || eb.right > sb.right - 1 : eb.top < sb.top + 1 || eb.bottom > sb.bottom - 1;
    if (!hidden) return;
    if (strip) strip.scrollTo({ left: strip.scrollLeft + (eb.left - sb.left), behavior: "smooth" });
    else scrollBox.scrollTo({ top: Math.max(0, scrollBox.scrollTop + (eb.top - sb.top) - 10), behavior: "smooth" });
  }, [selected]);

  const rows = (scroll = false) =>
    NAV_GROUPS.map((group) => (
      <div key={group.id} className="py-1" {...(scroll ? { style: { flex: "0 0 auto" } } : {})}>
        <div className="px-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted">{group.title}</div>
        <ul className={scroll ? "flex gap-1" : ""}>
          {MODULES.filter((item) => item.group === group.id).map((item) => {
            const active = item.key === selected;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => setSelected(item.key)}
                  aria-pressed={active}
                  data-key={item.key}
                  className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors duration-[100ms] ease-out ${
                    active ? "bg-tint font-medium text-navy" : "text-secondary hover:bg-canvas hover:text-ink"
                  } ${scroll ? "h-8 whitespace-nowrap" : ""}`}
                >
                  <Icon name={MODULE_ICON[item.key] ?? "layers"} size={15} className={active ? "text-navy" : "text-strong"} />
                  <span className="min-w-0 truncate">{item.title}</span>
                  {active ? <span aria-hidden className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-navy" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ));

  return (
    <div
      className="overflow-hidden border border-line bg-surface"
      style={{ borderRadius: 8, boxShadow: "0 1px 2px rgba(11, 13, 18, 0.05), 0 8px 24px rgba(11, 13, 18, 0.04)" }}
    >
      {/* Заголовок окна как у настоящей программы */}
      <div className="flex items-center gap-2.5 border-b border-line bg-canvas px-3.5 py-2">
        <span aria-hidden className="flex gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-strong" />
        </span>
        <span key={`u-${current.key}`} className="wedom-swap num min-w-0 truncate rounded-md border border-line bg-surface px-2 py-0.5 text-[11.5px] text-secondary">
          {current.href}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[11.5px] text-muted">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ok" />
          живое демо
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[264px_minmax(0,1fr)]">
        {/* Меню: в лендинге живёт так же, как в программе */}
        <nav ref={navRef} aria-label="Меню демо" className="min-w-0 border-b border-line md:max-h-[620px] md:overflow-y-auto md:border-b-0 md:border-r">
          <div className="hidden p-1.5 md:block">{rows()}</div>
          <div data-strip="" className="flex gap-1 overflow-x-auto p-1.5 md:hidden">{rows(true)}</div>
        </nav>

        {/* Живой раздел */}
        <div className="min-w-0 bg-canvas">
          <div key={`n-${current.key}`} className="wedom-swap flex items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{current.title}</h3>
              <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-5 text-secondary">{note}</p>
            </div>
            <a
              href={current.href}
              target="_blank"
              rel="noreferrer"
              className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-navy transition-colors duration-[120ms] ease-out hover:text-navy-hover"
            >
              Во весь экран
              <Icon name="arrow" size={13} />
            </a>
          </div>
          <div key={`f-${current.key}`} className="wedom-swap border-t border-line bg-subtle">
            <iframe
              key={current.href}
              src={current.href}
              title={`Демо: ${current.title}`}
              loading="lazy"
              className="block h-[420px] w-full border-0 md:h-[540px]"
            />
          </div>
        </div>
      </div>
      <p className="border-t border-line bg-surface px-4 py-2.5 text-[12px] text-secondary">
        Справа настоящая программа, не картинка: листайте, нажимайте кнопки, данные в ней учебные и живые.
      </p>
    </div>
  );
}
