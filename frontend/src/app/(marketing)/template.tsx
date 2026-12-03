/** Обёртка каждой страницы лендинга. id="main" — цель ссылки «Перейти к содержанию» из layout. */
export default function MarketingTemplate({ children }: { children: React.ReactNode }) {
  return (
    <div className="lp-page" id="main" tabIndex={-1}>
      {children}
    </div>
  );
}
