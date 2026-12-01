"use client";

import { useCallback, useMemo, useState } from "react";
import { formatArea, formatMoney, unitTotal, type UnitStatus } from "@wedom/shared";
import { ChessGrid, ChessLegend, countByStatus } from "@/features/sales/chess-grid";
import { unitRoomsLabel } from "@/features/sales/labels";
import { StatusTag } from "@/features/sales/status-tag";
import { useSampleState } from "./sample-state";

const BLOCK_ID = "blk-park-a";

/**
 * Шахматка CRM на лендинге: тот же ChessGrid и та же легенда-фильтр, что в /crm, на учебных данных.
 * Нажатие на клетку показывает карточку помещения под сеткой; бронь и договор открываются только в самой CRM.
 * Стили сетки — копия в styles/landing-chess.css (workspace.css лендинг не грузит).
 */
export function LandingChess() {
  const state = useSampleState();
  const units = useMemo(
    () => state.units.filter((unit) => unit.blockId === BLOCK_ID && unit.category !== "parking" && unit.category !== "storage"),
    [state.units],
  );
  const counts = useMemo(() => countByStatus(units), [units]);
  const [active, setActive] = useState<UnitStatus[]>([]);
  const [floor, setFloor] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const matches = useMemo(() => {
    if (!active.length && floor === null) return null;
    return new Set(units.filter((unit) => (!active.length || active.includes(unit.status)) && (floor === null || unit.floor === floor)).map((unit) => unit.id));
  }, [units, active, floor]);

  const toggle = useCallback((status: UnitStatus) => {
    setActive((list) => (list.includes(status) ? list.filter((item) => item !== status) : [...list, status]));
  }, []);
  const pickFloor = useCallback((level: number) => setFloor((current) => (current === level ? null : level)), []);
  const select = useCallback((id: string) => setSelectedId((current) => (current === id ? null : id)), []);

  const block = state.blocks.find((item) => item.id === BLOCK_ID);
  const project = state.projects.find((item) => item.id === block?.projectId);
  const selected = units.find((unit) => unit.id === selectedId) ?? null;

  return (
    <div className="mkt-chess">
      <div className="mkt-chess-bar">
        <span className="text-[13px] font-medium text-ink">
          {project?.name} · {block?.name}
        </span>
        <span className="text-[13px] text-muted">{units.length} помещений · нажмите на этаж или клетку</span>
      </div>
      <ChessLegend counts={counts} active={active} onToggle={toggle} />
      <ChessGrid units={units} matches={matches} present={false} floor={floor} onPickFloor={pickFloor} onSelect={select} />
      {selected ? (
        <div className="mkt-chess-card" role="status">
          <div>
            <span className="text-[15px] font-medium text-ink">Квартира {selected.unitNumber}</span>
            <span className="ml-3 text-[13px] text-muted">
              этаж {selected.floor} · подъезд {selected.entrance}
            </span>
          </div>
          <dl>
            <div>
              <dt>Комнаты</dt>
              <dd>{unitRoomsLabel(selected)}</dd>
            </div>
            <div>
              <dt>Площадь</dt>
              <dd>{formatArea(selected.areaSqm)}</dd>
            </div>
            <div>
              <dt>Цена</dt>
              <dd>{formatMoney(unitTotal(selected), selected.currency)}</dd>
            </div>
            <div>
              <dt>Статус</dt>
              <dd>
                <StatusTag status={selected.status} />
              </dd>
            </div>
          </dl>
          <p className="text-[12px] text-muted">В CRM по нажатию на клетку открывается бронь или договор.</p>
        </div>
      ) : null}
    </div>
  );
}
