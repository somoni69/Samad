/** Телефон отдела продаж: шапка, подвал, меню, форма заявки и главная. */
export const SALES_PHONE = "+992 07 079 77 88";

/** Почта поддержки на /privacy. Пусто — почта не показывается, остаются форма, телефон и WhatsApp. */
export const SUPPORT_EMAIL: string = "";

/** Все страницы сайта: шапка (разделы и «Ещё»), лист «Меню» на телефоне и карта сайта в подвале. */
export const SITE_PAGES = [
  { href: "/developer", label: "Программа для застройщика", short: "Застройщику", group: "product" },
  { href: "/chessboard", label: "Шахматка продаж", short: "Шахматка", group: "product" },
  { href: "/analytics", label: "Аналитика и отчёты", short: "Аналитика", group: "product" },
  { href: "/buyer-portal", label: "Кабинет покупателя", short: "Кабинет покупателя", group: "product" },
  { href: "/installments", label: "Учёт рассрочки", short: "Рассрочка", group: "product" },
  { href: "/property-management", label: "Управляющей компании", short: "Управляющей компании", group: "company" },
  { href: "/region-tj", label: "Застройщику в Таджикистане", short: "Застройщику в Таджикистане", group: "company" },
  { href: "/about", label: "О нас", short: "О нас", group: "info" },
] as const;
