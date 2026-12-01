"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { clientById, contractFacts, formatDate, formatMoney, PACKAGES, scheduleStatus, telHref, unitById, type PackageId } from "@wedom/shared";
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
  const facts = contract ? contractFacts(state, contract, state.today) : null;
  const schedule = contract
    ? state.scheduleItems.filter((item) => item.contractId === contract.id).sort((a, b) => a.installmentNumber - b.installmentNumber)
    : [];
  const tallest = Math.max(1, ...schedule.map((item) => item.plannedAmount));
  const paidCount = schedule.filter((item) => item.paidAmount >= item.plannedAmount - 0.001).length;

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
          <div className="flex flex-col items-start gap-4">
            <p className="mkt-lede">
              Кассир принял взнос — график договора, долг покупателя и отчёт директора меняются сразу. Без сверок в Excel.
            </p>
            <Link href="/installments" className="mkt-btn mkt-btn-quiet mkt-btn-sm">
              Как считается график <Chevron />
            </Link>
          </div>
        </div>
        {contract && facts && schedule.length ? (
          <div className="mkt-cells mkt-money">
            <figure className="mkt-cell mkt-plan">
              <figcaption className="mkt-plan-head">
                <span>
                  График взносов · договор <span className="num">{contract.number}</span>
                  {unit ? ` · кв. ${unit.unitNumber}` : ""}
                  {client ? ` · ${client.fullName}` : ""}
                </span>
                <span className="mkt-plan-legend">
                  <span>
                    <i data-s="paid" aria-hidden />
                    оплачен
                  </span>
                  <span>
                    <i data-s="overdue" aria-hidden />
                    просрочен
                  </span>
                  <span>
                    <i data-s="pending" aria-hidden />
                    ожидается
                  </span>
                </span>
              </figcaption>
              {/* Столбик — взнос: высота — сумма по графику, заливка — сколько из неё уже в кассе. */}
              <ol className="mkt-plan-bars" aria-label={`${schedule.length} взносов, оплачено ${paidCount}`}>
                {schedule.map((item) => {
                  const status = scheduleStatus(item, state.today);
                  const height = (item.plannedAmount / tallest) * 100;
                  const fill = item.plannedAmount > 0 ? Math.min(1, item.paidAmount / item.plannedAmount) * 100 : 0;
                  return (
                    <li
                      key={item.id}
                      data-s={status}
                      title={`№${item.installmentNumber} · ${formatDate(item.dueDate)} · ${formatMoney(item.plannedAmount)} · ${STATUS_LABEL[status]}`}
                    >
                      <span className="mkt-plan-bar" style={{ height: `${height}%` }}>
                        <span style={{ height: `${fill}%` }} />
                      </span>
                      <span className="mkt-plan-n num">{item.installmentNumber}</span>
                    </li>
                  );
                })}
              </ol>
            </figure>
            <dl className="mkt-money-figures">
              <div className="mkt-cell">
                <dt>Оплачено</dt>
                <dd>{formatMoney(facts.paid, contract.currency)}</dd>
                <p>
                  {Math.round(facts.paidPercent)}% договора · взносов {paidCount} из {schedule.length}
                </p>
              </div>
              <div className="mkt-cell">
                <dt>Остаток</dt>
                <dd>{formatMoney(facts.remaining, contract.currency)}</dd>
                <p>на {formatDate(state.today)}</p>
              </div>
              <div className="mkt-cell">
                <dt>Следующий взнос</dt>
                <dd>{facts.nextAmount ? formatMoney(facts.nextAmount, contract.currency) : "—"}</dd>
                <p>{facts.nextDate ? `до ${formatDate(facts.nextDate)}` : "график закрыт"}</p>
              </div>
              <div className="mkt-cell">
                <dt>Просрочка</dt>
                <dd>{facts.overdue ? formatMoney(facts.overdue, contract.currency) : "нет"}</dd>
                <p>{facts.overdue ? `${facts.daysOverdue} дн. с ${formatDate(facts.earliestOverdueDate ?? state.today)}` : "покупатель платит по графику"}</p>
              </div>
            </dl>
          </div>
        ) : null}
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
