import { Geologica, JetBrains_Mono, Onest } from "next/font/google";

/*
 * Шрифты светлого лендинга — только для страниц сайта, CRM остаётся на своих.
 * Geologica — заголовки (чёткий гротеск с характером), Onest — текст и кнопки,
 * JetBrains Mono — отметки чертежа: высоты, номера квартир, суммы в подписях.
 */
const display = Geologica({
  subsets: ["latin", "cyrillic"],
  variable: "--lp-ff-display",
  display: "swap",
});

const body = Onest({
  subsets: ["latin", "cyrillic"],
  variable: "--lp-ff-body",
  display: "swap",
});

const marks = JetBrains_Mono({
  subsets: ["latin", "cyrillic"],
  variable: "--lp-ff-mono",
  display: "swap",
});

export const landingFonts = `${display.variable} ${body.variable} ${marks.variable}`;
