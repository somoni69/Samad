import type { Metadata } from "next";
import { formatDate, RELEASES } from "@wedom/shared";
import { ActionLink, CARD_SHADOW, CtaBand, MarketingHero, Section, TextLink } from "@/features/marketing/frame";

export const metadata: Metadata = {
  title: "Журнал обновлений",
  description: "Инженерный журнал WeEstate со ссылками в демо-стенд.",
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
  const latest = entries[0];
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
        aside={
          latest ? (
            <div className="border border-line bg-surface p-5" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] text-secondary">Последняя запись</span>
                <span className="num text-[13px] text-muted">{formatDate(latest.date)}</span>
              </div>
              <div className="num mt-3 text-[40px] font-medium leading-none tracking-[-0.02em] text-navy">{latest.version}</div>
              <div className="mt-3 text-[16px] font-semibold tracking-[-0.01em] text-ink">{latest.title}</div>
              <p className="mt-1 text-[14px] leading-6 text-secondary">{latest.points[0]}</p>
            </div>
          ) : null
        }
      />
      <Section title="Записи" split>
        <ol>
          {entries.map((entry, index) => (
            <li key={entry.version} className="relative grid grid-cols-[20px_minmax(0,1fr)] gap-4 pb-6 last:pb-0 md:grid-cols-[96px_20px_minmax(0,1fr)]">
              <div className="num hidden pt-4 text-right text-[12px] text-muted md:block">{formatDate(entry.date)}</div>
              <div className="relative">
                <span className={`absolute left-1/2 top-[19px] z-10 h-3 w-3 -translate-x-1/2 border-2 ${index === 0 ? "border-navy bg-navy" : "border-strong bg-surface"}`} style={{ borderRadius: 6 }} />
                {index < entries.length - 1 ? <span className="absolute -bottom-6 left-1/2 top-[25px] w-px -translate-x-1/2 bg-line" aria-hidden /> : null}
              </div>
              <div className="min-w-0 border border-line bg-surface p-4 md:p-5" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">{entry.title}</h3>
                  <span className="num shrink-0 border border-line bg-canvas px-2 py-0.5 text-[12px] text-secondary" style={{ borderRadius: 4 }}>
                    {entry.version}
                  </span>
                </div>
                <div className="num mt-1 text-[12px] text-muted md:hidden">{formatDate(entry.date)}</div>
                {entry.points.map((point) => (
                  <p key={point} className="mt-2 text-[14px] leading-6 text-secondary">
                    {point}
                  </p>
                ))}
                {"href" in entry ? (
                  <div className="mt-2">
                    <TextLink href={entry.href}>{entry.link}</TextLink>
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </Section>
      <CtaBand title="Посмотрите изменения в демо" text="Правила, шахматка и касса в демо: вход по почте сотрудника, пароль не нужен.">
        <ActionLink href="/app/today" tone="inverse">
          Открыть демо
        </ActionLink>
        <ActionLink href="/pricing" tone="outline-inverse">
          Посмотреть тариф
        </ActionLink>
      </CtaBand>
    </main>
  );
}