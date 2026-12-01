"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import {
  MODULES,
  NAV_GROUPS,
  accountById,
  clientById,
  contractFacts,
  formatDate,
  formatMoney,
  licenseOf,
  scheduleStatus,
  unitById,
} from "@wedom/shared";
import { useSampleState } from "@/features/marketing/sample-state";
import { Photo } from "@/components/media/photo";
import { Elevation } from "@/features/marketing/elevation";
import { Arrow, MODULE_COUNT } from "@/features/marketing/frame";

/* Hallmark · genre: editorial · macrostructure: Map / Diagram — первый экран занимает чертёж фасадов из учебных данных.
 * theme: custom «Проект» (обсидиан, изумрудная линия) · nav: N9 · footer: Ft1. */

const ALL_BLOCKS = ["blk-park-b", "blk-park-a", "blk-sample", "blk-park-c", "blk-example"];
const PHONE_BLOCKS = ["blk-park-a", "blk-sample", "blk-park-c"];
const STATUS_LABEL = { paid: "оплачен", partial: "частично", overdue: "просрочен", pending: "ожидается" } as const;
const step = (index: number) => ({ "--i": index }) as CSSProperties;

export default function HomePage() {
  const state = useSampleState();

  const homes = state.units.filter((unit) => unit.category !== "parking" && unit.category !== "storage");
  const phoneHomes = homes.filter((unit) => PHONE_BLOCKS.includes(unit.blockId)).length;
  const soldHomes = homes.filter((unit) => unit.status === "sold" || unit.status === "installment").length;
  const freeHomes = homes.filter((unit) => unit.status === "available").length;
  const license = licenseOf(state);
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
        .slice(0, 7)
    : [];

  return (
    <main data-wedom-home>
      <section className="mkt-hero mkt-wrap" aria-labelledby="hero-title">
        <div className="mkt-hero-head">
          <h1 id="hero-title" className="mkt-in max-w-[13ch]" style={step(0)}>
            Весь дом на одних цифрах
          </h1>
          <div className="mkt-in" style={step(2)}>
            <p className="mkt-lede">
              Шахматка продаж, договоры с графиком платежей, касса в долларах и сомони, склад и квартплата сданного дома. Одна
              база вместо таблиц Excel и кассовых тетрадей.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/crm/contact" className="mkt-btn mkt-btn-solid">
                Оставить заявку <Arrow />
              </Link>
              <Link href="/pricing" className="mkt-link">
                Посчитать лицензию
              </Link>
            </div>
            <p className="mt-4 text-[0.875rem] text-muted">Менеджер покажет Samad на ваших объектах и откроет доступ компании.</p>
          </div>
        </div>

        <figure className="mkt-figure">
          <figcaption className="mkt-figure-head">
            {/* Подпись описывает ровно то, что нарисовано: на телефоне чертёж показывает 3 блока из 5. */}
            <span className="hidden min-[900px]:inline">
              Фасады на примере: {ALL_BLOCKS.length} блоков, <span className="num">{homes.length}</span> квартир. Каждое окно —
              квартира.
            </span>
            <span className="min-[900px]:hidden">
              Фасады на примере: {PHONE_BLOCKS.length} блока из {ALL_BLOCKS.length}, <span className="num">{phoneHomes}</span> квартир.
              Каждое окно — квартира.
            </span>
            <span>Масштаб условный · этаж 3,0 м</span>
          </figcaption>
          <div className="mkt-figure-body">
            <div className="min-w-0">
              <Elevation state={state} ids={ALL_BLOCKS} className="mkt-elev-desktop" />
              <Elevation state={state} ids={PHONE_BLOCKS} className="mkt-elev-mobile" />
            </div>
            <div className="mkt-side">
              <div className="mkt-legend" aria-label="Условные обозначения">
                <span>
                  <i className="mkt-sw" data-s="sold" aria-hidden />
                  Продана
                </span>
                <span>
                  <i className="mkt-sw" data-s="installment" aria-hidden />
                  Рассрочка
                </span>
                <span>
                  <i className="mkt-sw" data-s="reserved" aria-hidden />
                  Бронь
                </span>
                <span>
                  <i className="mkt-sw" data-s="available" aria-hidden />
                  Свободна
                </span>
              </div>
              <table className="mkt-stamp">
                <caption className="sr-only">Штамп чертежа</caption>
                <tbody>
                  <tr>
                    <td>Объект</td>
                    <td>Пример Samad</td>
                  </tr>
                  <tr>
                    <td>Лист</td>
                    <td>Фасады, {ALL_BLOCKS.length} блоков</td>
                  </tr>
                  <tr>
                    <td>Квартир</td>
                    <td>{homes.length}</td>
                  </tr>
                  <tr>
                    <td>Продано</td>
                    <td>
                      {soldHomes} · {homes.length ? Math.round((soldHomes / homes.length) * 100) : 0}%
                    </td>
                  </tr>
                  <tr>
                    <td>Свободно</td>
                    <td>{freeHomes}</td>
                  </tr>
                  <tr>
                    <td>Дата</td>
                    <td>{formatDate(state.today)}</td>
                  </tr>
                </tbody>
              </table>
              <Link href="/chessboard" className="mkt-btn mkt-btn-line mkt-btn-sm justify-self-start">
                Как устроена шахматка <Arrow />
              </Link>
            </div>
          </div>
        </figure>
      </section>

      <section className="mkt-fold" aria-label="Фото">
        <Photo name="city-dusk" widths={[960, 1600, 2560]} sizes="100vw" alt="Жилые кварталы вечернего города, огни дорог" />
        <div className="mkt-wrap flex flex-wrap items-end justify-between gap-6 pb-10">
          <p className="mkt-display mkt-fold-text">Кассир принял взнос — договор, график и отчёт директора уже знают об этом.</p>
          <span className="mkt-credit">Фото: Curtain inin / Unsplash</span>
        </div>
      </section>

      <section className="mkt-doc mkt-wrap" aria-labelledby="money-title">
        <div className="mkt-split">
          <div className="min-w-0">
            <h2 id="money-title" className="max-w-[18ch]">
              Одно число — в договоре, в кассе и в отчёте
            </h2>
            <p className="mkt-lede mt-6 max-w-[56ch]">
              План и факт по договору, отклонение от графика и просрочка считаются одним расчётом. Тот же график печатается в
              договоре, его видит кассир при приёме денег, из него собирается отчёт по должникам.
            </p>
            {contract && schedule.length ? (
              <div className="mt-10 overflow-x-auto">
                <table className="mkt-table">
                  <caption>
                    График платежей · договор <span className="num">{contract.number}</span>
                    {unit ? ` · кв. ${unit.unitNumber}` : ""}
                    {client ? ` · ${client.fullName}` : ""}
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
              </div>
            ) : null}
            <div className="mt-6">
              <Link href="/installments" className="mkt-link">
                Как считается график и отклонение <Arrow />
              </Link>
            </div>
          </div>

          <div className="min-w-0">
            <div className="relative mx-auto w-full max-w-104 pb-12">
              <div className="mkt-arch">
                <Photo
                  name="balcony-warm"
                  widths={[700, 1200, 1800]}
                  sizes="(min-width: 1024px) 26rem, 90vw"
                  alt="Окно жилого дома с тёплым светом вечером"
                />
              </div>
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
            </div>
            <p className="mkt-credit mx-auto mt-14 w-full max-w-104 text-right">Фото: Mylène Haudebourg / Unsplash</p>
          </div>
        </div>
      </section>

      <section className="mkt-doc mkt-wrap pt-0" aria-labelledby="modules-title">
        <div className="border-t border-line pt-12">
          <h2 id="modules-title" className="max-w-[20ch]">
            {MODULE_COUNT} разделов — и все входят в цену
          </h2>
          <p className="mkt-lede mt-5 max-w-[60ch]">
            Отдельной платы за модуль нет. Администратор включает те разделы, которыми пользуется компания; на счёт это не
            влияет.
          </p>
        </div>
        <div className="mkt-index">
          {NAV_GROUPS.map((group) => (
            <div key={group.id} className="min-w-0">
              <h3>{group.title}</h3>
              {MODULES.filter((item) => item.group === group.id).map((item) => (
                <Link key={item.key} href={item.href}>
                  <span className="truncate">{item.title}</span>
                  <span aria-hidden>→</span>
                </Link>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="mkt-doc mkt-wrap pt-0" aria-labelledby="price-title">
        <div className="mkt-price">
          <div>
            <h2 id="price-title" className="sr-only">
              Тариф
            </h2>
            <p className="mkt-display mkt-stat">{license.pricePerUnit}</p>
            <p className="mt-3 max-w-[24ch] text-[1.125rem] text-secondary">сомони в год за одну квартиру в строящемся блоке</p>
          </div>
          <div>
            <p className="mkt-lede max-w-[58ch]">
              Квартиры сданного блока не оплачиваются. Сотрудники и модули — без доплаты. В примере сдан ЖК Пример, поэтому его{" "}
              <span className="num">{license.commissionedUnits}</span> квартир в расчёт не попадают: к оплате{" "}
              <span className="num">{formatMoney(license.annual, "TJS")}</span> в год.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/pricing" className="mkt-btn mkt-btn-solid">
                Посчитать свою цену <Arrow />
              </Link>
              <Link href="/pricing-details" className="mkt-link">
                Разбор на примерах
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
