import type { PackageId } from "@wedom/shared";

/*
 * Маленькие чертежи пакетов: то, что пакет показывает в CRM, а не абстрактный значок.
 * При наведении на карточку деталь чертежа плавно меняется (CSS в landing-light.css).
 */

function Sales() {
  // Шахматка 6×3: одна свободная клетка при наведении «продаётся».
  const cells = ["s", "i", "s", "f", "r", "s", "i", "s", "f", "s", "s", "i", "s", "r", "s", "s", "f", "s"];
  return (
    <svg viewBox="0 0 120 60" className="lp-art" aria-hidden>
      {cells.map((s, i) => (
        <rect key={i} x={6 + (i % 6) * 18.5} y={6 + Math.floor(i / 6) * 17} width={15} height={13} rx={2} data-s={s} className={i === 8 ? "lp-art-live" : undefined} />
      ))}
    </svg>
  );
}

function Warehouse() {
  // Остатки по позициям: столбики, один при наведении пополняется.
  const levels = [34, 22, 44, 16, 30];
  return (
    <svg viewBox="0 0 120 60" className="lp-art" aria-hidden>
      <line x1="4" x2="116" y1="54" y2="54" className="lp-art-base" />
      {levels.map((h, i) => (
        <rect key={i} x={10 + i * 21} y={54 - h} width={13} height={h} rx={1.5} className={i === 3 ? "lp-art-bar lp-art-grow" : "lp-art-bar"} />
      ))}
    </svg>
  );
}

function Construction() {
  // График работ: полосы этапов, текущая при наведении продвигается.
  const rows = [
    { x: 6, w: 40, done: 40 },
    { x: 34, w: 46, done: 30 },
    { x: 62, w: 52, done: 0 },
  ];
  return (
    <svg viewBox="0 0 120 60" className="lp-art" aria-hidden>
      <line x1="72" x2="72" y1="2" y2="58" className="lp-art-today" />
      {rows.map((row, i) => (
        <g key={i}>
          <rect x={row.x} y={8 + i * 17} width={row.w} height={9} rx={2} className="lp-art-plan" />
          {row.done ? <rect x={row.x} y={8 + i * 17} width={row.done} height={9} rx={2} className={i === 1 ? "lp-art-fact lp-art-move" : "lp-art-fact"} /> : null}
        </g>
      ))}
    </svg>
  );
}

function Finance() {
  // Касса по месяцам: приход и расход парами, линия остатка.
  const pairs = [
    [30, 18],
    [38, 22],
    [26, 20],
    [42, 24],
  ];
  return (
    <svg viewBox="0 0 120 60" className="lp-art" aria-hidden>
      <line x1="4" x2="116" y1="54" y2="54" className="lp-art-base" />
      {pairs.map(([inc, exp], i) => (
        <g key={i}>
          <rect x={10 + i * 27} y={54 - inc} width={9} height={inc} rx={1.5} className="lp-art-in" />
          <rect x={21 + i * 27} y={54 - exp} width={9} height={exp} rx={1.5} className="lp-art-out" />
        </g>
      ))}
      <path d="M8 40 L36 33 L63 36 L90 26 L114 22" className="lp-art-line" />
    </svg>
  );
}

const ART: Record<PackageId, () => React.ReactElement> = {
  sales: Sales,
  warehouse: Warehouse,
  construction: Construction,
  finance: Finance,
};

export function PackageArt({ id }: { id: PackageId }) {
  const Art = ART[id];
  return <Art />;
}
