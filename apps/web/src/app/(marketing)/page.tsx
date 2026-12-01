"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { accountById, clientById, contractFacts, formatDate, formatMoney, PACKAGES, scheduleStatus, telHref, unitById, type PackageId } from "@wedom/shared";
import { useSampleState } from "@/features/marketing/sample-state";
import { DotField } from "@/features/marketing/dot-field";
import { SALES_PHONE } from "@/features/marketing/site-pieces";

/* Лендинг v3: чёрный лист, простой гротеск, волосяные линии и ячейки в рамках.
 * Первый экран — комплекс из учебных данных, нарисованный точками: каждая точка — квартира. */

const ALL_BLOCKS = ["blk-park-b", "blk-park-a", "blk-sample", "blk-park-c", "blk-example"];
const PHONE_BLOCKS = ["blk-park-a", "blk-sample", "blk-park-c"];
const STATUS_LABEL = { paid: "оплачен", partial: "частично", overdue: "просрочен", pending: "ожидается" } as const;
const step = (index: number) => ({ "--i": index }) as CSSProperties;

/** Что входит в пакет — три строки, и куда вести за подробностями. */
const PACKAGE_DETAILS: Record<PackageId, { points: string[]; href: string }> = {
  sales: { points: ["Шахматка и бронь квартир", "Договор с графиком платежей", "Кабинет покупателя"], href: "/chessboard" },
  warehouse: { points: ["Остатки по объектам", "Заявки прорабов на склад", "Накладные поставщиков"], href: "/developer" },
  construction: { points: ["График работ по блокам", "Сроки и отставание", "Задачи бригадам"], href: "/developer" },
  finance: { points: ["Касса в TJS и USD", "Ведомость и долги", "Квартплата сданного дома"], href: "/installments" },
};

const FIGURES = [
  { value: "4 пакета", note: "продажи, склад, стройка, финансы" },
  { value: "TJS · USD", note: "касса и договоры в двух валютах" },
  { value: "1 оплата", note: "лицензия ваша навсегда" },
  { value: "30 дней", note: "правок под вашу компанию после оплаты" },
];

const STEPS = [
  { title: "Заявка", text: "Оставляете номер — менеджер перезвонит и договорится о показе." },
  { title: "Показ на ваших объектах", text: "Заводим ваш блок и показываем шахматку, договор и кассу на нём." },
  { title: "Разовая оплата", text: "Платите один раз за нужные пакеты — лицензия остаётся у компании навсегда." },
  { title: "30 дней правок", text: "Месяц после оплаты подстраиваем Samad под ваши договоры и отчёты." },
];

function Chevron() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function Tag({ children }: { children: ReactNode }) {
  return (
    <p className="mkt-tag">
      <i aria-hidden />
      {children}
    </p>
  );
}

export default function HomePage() {
  const state = useSampleState();

  const income = state.cashTx
    .filter((tx) => tx.status === "posted" && tx.type === "income" && tx.contractId)
    .sort((a, b) => b.txDate.localeCompare(a.txDate))[0];
  const contract = income ? state.contracts.find((item) => item.id === income.contractId) : undefined;
  const client = contract ? clientById(state, contract.clientId) : undefined;
  const unit = contract ? unitById(state, contract.unitId) : undefined;
  const facts = contract ? contractFacts(state, contract) : null;
  const schedule = contract
    ? state.scheduleItems
        .filter((item) => item.contractId === contract.id)
        .sort((a, b) => a.installmentNumber - b.installmentNumber)
        .slice(0, 6)
    : [];

  return (
    <main data-wedom-home>
      <section className="mkt-wrap mkt-v3-hero" aria-labelledby="hero-title">
        <p className="mkt-kicker mkt-in" style={step(0)}>
          Для застройщиков Таджикистана
        </p>
        <h1 id="hero-title" className="mkt-in" style={step(1)}>
          Продажи, касса и стройка.
          <br />В одной системе.
        </h1>
        <div className="mkt-hairline" aria-hidden />

        <DotField state={state} ids={ALL_BLOCKS} className="mkt-field mkt-field-wide" />
        <DotField state={state} ids={PHONE_BLOCKS} className="mkt-field mkt-field-narrow" />

        <div className="mkt-v3-hero-foot mkt-in" style={step(2)}>
          <p className="mkt-bars">
            <span>Каждая точка — квартира. Зелёные проданы, синие в рассрочке.</span>
            <span>Шахматка, договоры, касса в TJS и USD, склад и квартплата.</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/crm/contact" className="mkt-btn mkt-btn-solid">
              Оставить заявку <Chevron />
            </Link>
            <a href={telHref(SALES_PHONE)} className="mkt-btn mkt-btn-quiet num">
              {SALES_PHONE}
            </a>
          </div>
        </div>
      </section>

      <section className="mkt-wrap mkt-v3-section pt-0" aria-label="Коротко о Samad">
        <dl className="mkt-cells mkt-cells-4">
          {FIGURES.map((item) => (
            <div key={item.value} className="mkt-cell">
              <dt className="mkt-figure-value">{item.value}</dt>
              <dd>{item.note}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mkt-wrap mkt-v3-section" aria-labelledby="packages-title">
        <Tag>Пакеты</Tag>
        <div className="mkt-v3-head">
          <h2 id="packages-title">Четыре пакета. Одна база.</h2>
          <p className="mkt-lede">Берёте только нужные. Проекты, сотрудники, пользователи и права входят в каждую лицензию.</p>
        </div>
        <div className="mkt-cells mkt-cells-4">
          {PACKAGES.map((pkg, index) => (
            <article key={pkg.id} className="mkt-cell mkt-pkg">
              <span className="mkt-pkg-n num">0{index + 1}</span>
              <h3>{pkg.title}</h3>
              <ul>
                {PACKAGE_DETAILS[pkg.id].points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <Link href={PACKAGE_DETAILS[pkg.id].href} className="mkt-btn mkt-btn-quiet mkt-btn-sm mt-auto self-start">
                Подробнее <Chevron />
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="mkt-wrap mkt-v3-section" aria-labelledby="money-title">
        <Tag>Деньги</Tag>
        <div className="mkt-v3-head">
          <h2 id="money-title">Одно число — в договоре, в кассе и в отчёте.</h2>
          <p className="mkt-lede">
            Кассир принял взнос — график договора, долг покупателя и отчёт директора меняются сразу. Без сверок в Excel.
          </p>
        </div>
        <div className="mkt-cells mkt-money">
          <div className="mkt-cell min-w-0 overflow-x-auto">
            {contract && schedule.length ? (
              <table className="mkt-table">
                <caption>
                  График платежей · договор <span className="num">{contract.number}</span>
                  {unit ? ` · кв. ${unit.unitNumber}` : ""}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">№</th>
                    <th scope="col">Срок</th>
                    <th scope="col" className="r">
                      План
                    </th>
                    <th scope="col" className="r">
                      Оплачено
                    </th>
                    <th scope="col">Статус</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule.map((item) => {
                    const status = scheduleStatus(item, state.today);
                    return (
                      <tr key={item.id}>
                        <td className="num">{item.installmentNumber}</td>
                        <td className="num">{formatDate(item.dueDate)}</td>
                        <td className="num r">{formatMoney(item.plannedAmount)}</td>
                        <td className="num r">{formatMoney(item.paidAmount)}</td>
                        <td>
                          <span className="mkt-dot" data-s={status} aria-hidden />
                          {STATUS_LABEL[status]}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {facts ? (
                  <tfoot>
                    <tr>
                      <td colSpan={3}>Остаток на {formatDate(state.today)}</td>
                      <td className="num r" colSpan={2}>
                        {formatMoney(facts.remaining, contract.currency)}
                      </td>
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            ) : null}
          </div>
          <div className="mkt-cell mkt-money-side">
            {income ? (
              <div className="mkt-receipt" aria-label="Приходный кассовый ордер на примере">
                <b>ПРИХОДНЫЙ КАССОВЫЙ ОРДЕР</b>
                <br />№ {income.number} от {formatDate(income.txDate)}
                <hr />
                Принято от: {client?.fullName}
                <br />
                Основание: взнос по договору {contract?.number}
                {unit ? `, кв. ${unit.unitNumber}` : ""}
                <br />
                Касса: {accountById(state, income.accountId)?.name ?? "основная"}
                <hr />
                <span className="big">{formatMoney(income.amount, income.currency)}</span>
                <br />
                Кассир ______________
              </div>
            ) : null}
            <Link href="/installments" className="mkt-btn mkt-btn-quiet mkt-btn-sm self-start">
              Как считается график <Chevron />
            </Link>
          </div>
        </div>
      </section>

      <section className="mkt-wrap mkt-v3-section" aria-labelledby="connect-title">
        <Tag>Подключение</Tag>
        <div className="mkt-cells mkt-connect">
          <div className="mkt-cell flex flex-col gap-5">
            <h2 id="connect-title">Покажем Samad на ваших объектах.</h2>
            <p className="mkt-lede">Без подписки: оплата один раз, лицензия остаётся у компании.</p>
            <div className="mt-auto flex flex-wrap items-center gap-2">
              <Link href="/crm/contact" className="mkt-btn mkt-btn-solid">
                Оставить заявку <Chevron />
              </Link>
              <a href={telHref(SALES_PHONE)} className="mkt-btn mkt-btn-quiet num">
                {SALES_PHONE}
              </a>
            </div>
          </div>
          <ol className="mkt-cell mkt-steps">
            {STEPS.map((item) => (
              <li key={item.title}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="m5 12 5 5 9-10" />
                </svg>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </main>
  );
}
