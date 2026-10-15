import type { Metadata } from "next";
import { formatDate, RELEASES } from "@wedom/shared";
import { ActionLink, MarketingHero, TextLink } from "@/features/marketing/frame";

export const metadata: Metadata = {
  title: "Журнал обновлений",
  description: "Инженерный журнал WeDom со ссылками в демо-стенд.",
};

const EXTRA = [
  {
    version: "0.9.6",
    date: "2026-10-14",
    title: "Порог в правилах директора",
    points: [
      "Расход выше порога в долларах попадает в уведомление директору.",
      "Порог, ликвидация платежа и просрочка рассрочки стоят на одном экране.",
    ],
    href: "/app/rules",
    link: "Открыть правила в демо",
  },
  {
    version: "0.9.3",
    date: "2026-09-18",
    title: "Фильтры сетки шахматки",
    points: [
      "Комнатность и статус сужают сетку и не меняют карточку квартиры.",
      "Режим во весь экран оставляет фонд для панели в офисе продаж.",
    ],
    href: "/app/chess",
    link: "Открыть шахматку в демо",
  },
  {
    version: "0.9.1",
    date: "2026-08-28",
    title: "Остаток в журнале кассы",
    points: [
      "Приход, расход, обмен и перевод пишут остаток счёта сразу после операции.",
      "Перевод между кассой, сейфом и расчётным счётом виден отдельным типом.",
    ],
    href: "/app/cashbox",
    link: "Открыть кассу в демо",
  },
] as const;

const entries = [...EXTRA, ...RELEASES].sort((a, b) => b.date.localeCompare(a.date));

export default function ChangelogPage() {
  return (
    <main>
      <MarketingHero
        title="Журнал обновлений"
        lead="Короткие инженерные записи. У трёх пунктов есть прямой переход в демо: правила, шахматка и касса."
        actions={
          <>
            <ActionLink href="/app/rules">Открыть правила</ActionLink>
            <ActionLink href="/app/chess" tone="secondary">
              Открыть шахматку
            </ActionLink>
          </>
        }
      />
      <section>
        <div className="mx-auto max-w-6xl px-5 py-8">
          <h2 className="text-[18px] font-semibold tracking-tight text-ink">Записи</h2>
          <ul className="mt-4 border border-line bg-surface" style={{ borderRadius: 6 }}>
            {entries.map((entry) => (
              <li key={entry.version} className="border-b border-line px-4 py-4 last:border-b-0">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-[15px] font-medium text-ink">{entry.title}</h3>
                  <span className="num text-[12px] text-muted">{entry.version}</span>
                </div>
                <div className="num mt-1 text-[12px] text-muted">{formatDate(entry.date)}</div>
                {entry.points.map((point) => (
                  <p key={point} className="mt-2 text-[14px] leading-6 text-secondary">
                    {point}
                  </p>
                ))}
                {"href" in entry ? (
                  <div className="mt-3">
                    <TextLink href={entry.href}>{entry.link}</TextLink>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
