/**
 * Обычный модуль (без "use client"): серверный корневой layout вставляет THEME_SCRIPT в <head> как текст.
 * Из клиентского модуля сервер получил бы не строку, а ссылку на клиентский экспорт.
 */

export const THEME_KEY = "samad-theme";

/** Выполняется в <head> до гидрации. Хранилище может быть недоступно — тогда тема системы. */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,m=null;try{m=localStorage.getItem("${THEME_KEY}")}catch(e){}var dark=m==="dark"||(m!=="light"&&!!window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);d.setAttribute("data-theme",dark?"dark":"light")})();`;
