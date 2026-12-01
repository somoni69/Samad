import Link from "next/link";
import { PACKAGES, type PackageId } from "@wedom/shared";

/** Одна строка описания пакета и куда вести за подробностями. */
const DETAILS: Record<PackageId, { text: string; href: string }> = {
  sales: { text: "Шахматка, бронь, договор с графиком платежей, кабинет покупателя", href: "/chessboard" },
  warehouse: { text: "Остатки по объектам, заявки прорабов на склад, накладные поставщиков", href: "/developer" },
  construction: { text: "График работ по блокам, сроки и отставание, задачи бригадам", href: "/developer" },
  finance: { text: "Касса в TJS и USD, ведомость, долги, квартплата сданного дома", href: "/installments" },
};

/** Пакеты списком, как оглавление: номер, название, одна строка, стрелка. Вся строка — ссылка. */
export function PackageList() {
  return (
    <ol className="mkt-pkg-list">
      {PACKAGES.map((pkg, index) => (
        <li key={pkg.id}>
          <Link href={DETAILS[pkg.id].href}>
            <span className="mkt-pkg-list-n num">0{index + 1}</span>
            <span className="mkt-pkg-list-title">{pkg.title}</span>
            <span className="mkt-pkg-list-text">{DETAILS[pkg.id].text}</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m9 6 6 6-6 6" />
            </svg>
          </Link>
        </li>
      ))}
    </ol>
  );
}
