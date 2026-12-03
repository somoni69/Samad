"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { PACKAGES, clientById, contractFacts, formatDate, formatMoney, scheduleStatus, telHref, unitById, type PackageId } from "@wedom/shared";
import { useSampleState } from "@/features/marketing/sample-state";
import { SALES_PHONE } from "@/features/landing/site";
import { Facade } from "@/features/landing/facade";
import { PackageArt } from "@/features/landing/package-art";
import { ArrowRight, Check, Crosshair } from "@/features/landing/icons";

/* Лендинг «Светлый чертёж»: белый лист, графитовый текст, тонкие линии, фирменный зелёный.
 * Первый экран — корпуса учебной компании фасадным чертежом: каждая клетка — квартира. */

const DESKTOP_BLOCKS = ["blk-park-b", "blk-park-a", "blk-sample"];
const PHONE_BLOCKS = ["blk-park-a", "blk-sample"];
const STATUS_LABEL = { paid: "оплачен", partial: "частично", overdue: "просрочен", pending: "ожидается" } as const;
const order = (index: number) => ({ "--i": index }) as CSSProperties;

const FIGURES = [
  { value: "4 пакета", note: "продажи, склад, стройка, финансы" },
  { value: "TJS · USD", note: "касса и договоры в двух валютах" },
  { value: "1 оплата", note: "лицензия ваша навсегда" },
  { value: "30 дней", note: "правок под вашу компанию после оплаты" },
];

const DETAILS: Record<PackageId, { text: string; href: string }> = {
  sales: { text: "Шахматка, бронь, договор с графиком платежей, кабинет покупателя.", href: "/chessboard" },
  warehouse: { text: "Остатки по объектам, заявки прорабов на склад, накладные поставщиков.", href: "/developer" },
  construction: { text: "График работ по блокам, сроки и отставание, задачи бригадам.", href: "/developer" },
  finance: { text: "Касса в TJS и USD, ведомость, долги, квартплата сданного дома.", href: "/installments" },
};

const STEPS = [
  { title: "Заявка", text: "Оставляете номер — менеджер перезвонит и договорится о показе." },
  { title: "Показ на ваших объектах", text: "Заводим ваш блок и показываем шахматку, договор и кассу на нём." },
  { title: "Разовая оплата", text: "Платите один раз за нужные пакеты — лицензия остаётся у компании навсегда." },
  { title: "30 дней правок", text: "Месяц после оплаты подстраиваем Samad под ваши договоры и отчёты." },
];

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
    <main data-wedom-home className="lp-home">
      {/* Первый экран */}
      <section className="lp-hero" aria-labelledby="hero-title">
        <div className="lp-wrap lp-hero-grid">
          <div className="lp-hero-copy">
            <p className="lp-hero-for lp-rise" style={order(0)}>
              Для застройщиков Таджикистана
            </p>
            <h1 id="hero-title" className="lp-rise" style={order(1)}>
              Продажи, касса и&nbsp;стройка в&nbsp;одной системе
            </h1>
            <p className="lp-lead lp-rise" style={order(2)}>
              Шахматка, договоры с графиком платежей, касса в TJS и USD, склад и квартплата сданного дома. Одна база вместо таблиц Excel и
              кассовых тетрадей.
            </p>
            <div className="lp-actions lp-rise" style={order(3)}>
              <Link href="/crm/contact" className="lp-btn lp-btn-primary">
                Оставить заявку
                <ArrowRight />
              </Link>
              <a href={telHref(SALES_PHONE)} className="lp-btn lp-btn-ghost lp-mono">
                {SALES_PHONE}
              </a>
            </div>
            <p className="lp-hero-note lp-rise" style={order(4)}>
              Менеджер покажет Samad на ваших объектах и откроет доступ компании.
            </p>
          </div>
          <div className="lp-hero-visual lp-rise" style={order(2)}>
            <Facade state={state} ids={DESKTOP_BLOCKS} className="lp-only-desktop" />
            <Facade state={state} ids={PHONE_BLOCKS} className="lp-only-phone" />
          </div>
        </div>
      </section>

      {/* Коротко о Samad */}
      <section className="lp-wrap" aria-label="Коротко о Samad">
        <dl className="lp-figures" data-reveal>
          {FIGURES.map((item, index) => (
            <div key={item.value} className="lp-figure" style={order(index)}>
              <dt>{item.value}</dt>
              <dd>{item.note}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Пакеты */}
      <section className="lp-section" aria-labelledby="packages-title">
        <div className="lp-wrap">
          <div className="lp-head" data-reveal>
            <h2 id="packages-title">Четыре пакета. Одна база.</h2>
            <p className="lp-lead">Берёте только нужные. Проекты, сотрудники, пользователи и права входят в каждую лицензию.</p>
          </div>
          <ul className="lp-cards" data-cols="4">
            {PACKAGES.map((pkg, index) => (
              <li key={pkg.id} className="lp-card-cell" data-reveal style={order(index)}>
                <Link href={DETAILS[pkg.id].href} className="lp-card">
                  <Crosshair at="tl" />
                  <Crosshair at="br" />
                  <PackageArt id={pkg.id} />
                  <span className="lp-card-title">
                    {pkg.title}
                    <ArrowRight />
                  </span>
                  <span className="lp-card-text">{DETAILS[pkg.id].text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Деньги */}
      <section className="lp-section lp-section-sheet" aria-labelledby="money-title">
        <div className="lp-wrap">
          <div className="lp-head lp-head-split" data-reveal>
            <h2 id="money-title">Одно число — в&nbsp;договоре, в&nbsp;кассе и&nbsp;в&nbsp;отчёте.</h2>
            <div className="lp-head-aside">
              <p className="lp-lead">Кассир принял взнос — график договора, долг покупателя и отчёт директора меняются сразу. Без сверок в Excel.</p>
              <Link href="/installments" className="lp-link">
                Как считается график
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
          {contract && facts && schedule.length ? (
            <div className="lp-money">
              <figure className="lp-panel lp-plan" data-reveal>
                <figcaption className="lp-plan-head">
                  <span>
                    График взносов · договор <span className="lp-mono">{contract.number}</span>
                    {unit ? ` · кв. ${unit.unitNumber}` : ""}
                    {client ? ` · ${client.fullName}` : ""}
                  </span>
                  <span className="lp-plan-legend">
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
                <ol className="lp-plan-bars" aria-label={`${schedule.length} взносов, оплачено ${paidCount}`}>
                  {schedule.map((item, index) => {
                    const status = scheduleStatus(item, state.today);
                    const height = (item.plannedAmount / tallest) * 100;
                    const fill = item.plannedAmount > 0 ? Math.min(1, item.paidAmount / item.plannedAmount) * 100 : 0;
                    return (
                      <li
                        key={item.id}
                        data-s={status}
                        style={order(index)}
                        title={`№${item.installmentNumber} · ${formatDate(item.dueDate)} · ${formatMoney(item.plannedAmount)} · ${STATUS_LABEL[status]}`}
                      >
                        <span className="lp-plan-bar" style={{ height: `${height}%` }}>
                          <span style={{ height: `${fill}%` }} />
                        </span>
                        <span className="lp-plan-n lp-mono">{item.installmentNumber}</span>
                      </li>
                    );
                  })}
                </ol>
              </figure>
              <dl className="lp-money-figures">
                {[
                  { label: "Оплачено", value: formatMoney(facts.paid, contract.currency), note: `${Math.round(facts.paidPercent)}% договора · взносов ${paidCount} из ${schedule.length}` },
                  { label: "Остаток", value: formatMoney(facts.remaining, contract.currency), note: `на ${formatDate(state.today)}` },
                  {
                    label: "Следующий взнос",
                    value: facts.nextAmount ? formatMoney(facts.nextAmount, contract.currency) : "—",
                    note: facts.nextDate ? `до ${formatDate(facts.nextDate)}` : "график закрыт",
                  },
                  {
                    label: "Просрочка",
                    value: facts.overdue ? formatMoney(facts.overdue, contract.currency) : "нет",
                    note: facts.overdue ? `${facts.daysOverdue} дн. с ${formatDate(facts.earliestOverdueDate ?? state.today)}` : "покупатель платит по графику",
                    bad: facts.overdue > 0,
                  },
                ].map((item, index) => (
                  <div key={item.label} className="lp-panel lp-money-figure" data-reveal style={order(index)} data-bad={item.bad || undefined}>
                    <dt>{item.label}</dt>
                    <dd className="lp-mono">{item.value}</dd>
                    <p>{item.note}</p>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </div>
      </section>

      {/* Подключение */}
      <section className="lp-section" aria-labelledby="connect-title">
        <div className="lp-wrap">
          <div className="lp-head" data-reveal>
            <h2 id="connect-title">От заявки до работы — четыре шага.</h2>
            <p className="lp-lead">Без подписки: оплата один раз, лицензия остаётся у компании.</p>
          </div>
          <ol className="lp-steps" data-reveal>
            {STEPS.map((item, index) => (
              <li key={item.title} className="lp-step" style={order(index)}>
                <span className="lp-step-dot" aria-hidden>
                  <Check size={14} />
                </span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Финальный призыв */}
      <section className="lp-wrap lp-cta-wrap" aria-labelledby="cta-title">
        <div className="lp-cta" data-reveal>
          <Crosshair at="tl" />
          <Crosshair at="br" />
          <div className="lp-cta-copy">
            <h2 id="cta-title">Покажем Samad на&nbsp;ваших объектах.</h2>
            <p className="lp-lead">Заведём ваш блок и пройдём путь от брони до отчёта директора на ваших цифрах.</p>
          </div>
          <div className="lp-actions">
            <Link href="/crm/contact" className="lp-btn lp-btn-primary">
              Оставить заявку
              <ArrowRight />
            </Link>
            <a href={telHref(SALES_PHONE)} className="lp-btn lp-btn-ghost lp-mono">
              {SALES_PHONE}
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
