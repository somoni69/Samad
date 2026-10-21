"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  formatArea,
  formatDate,
  formatMoney,
  projectById,
  sum2,
  unitTotal,
  type Block,
  type Currency,
  type Project,
  type Unit,
  type UnitCategory,
} from "@wedom/shared";
import {
  Badge,
  Button,
  DataTable,
  FilterBar,
  KpiGrid,
  Modal,
  NumberField,
  PageHeader,
  SelectField,
  STATUS_LABEL,
  TextArea,
  TextField,
  type DataColumn,
} from "@wedom/ui";
import { parseDecimal, parseInteger } from "@/features/directories/parse";
import { Money } from "@/features/finance/display";
import { apiPost, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";

const CATEGORY_LABEL: Record<UnitCategory, string> = {
  apartment: "Квартира",
  penthouse: "Пентхаус",
  commercial: "Коммерция",
  parking: "Паркинг",
  storage: "Кладовая",
};

type UnitRow = Unit & { n: number };

function roomType(rooms: number) {
  if (rooms <= 0) return "—";
  return `${rooms}-комн.`;
}

type UnitImportRow = {
  entrance: number;
  floor: number;
  unitNumber: string;
  category: UnitCategory;
  rooms: number;
  areaSqm: number;
  pricePerSqm: number;
  currency: Currency;
};

const HEADER_WORDS = ["подъезд", "этаж", "номер", "категория", "комнат", "площадь", "цена", "валюта", "entrance", "floor", "category", "rooms", "area", "price", "currency"];

function categoryFromCell(raw: string): UnitCategory | null {
  const key = raw.trim().toLowerCase();
  if (key === "apartment" || key === "квартира") return "apartment";
  if (key === "penthouse" || key === "пентхаус") return "penthouse";
  if (key === "commercial" || key === "коммерция") return "commercial";
  if (key === "parking" || key === "паркинг") return "parking";
  if (key === "storage" || key === "кладовая") return "storage";
  return null;
}

function currencyFromCell(raw: string): Currency | null {
  const key = raw.trim().toUpperCase();
  if (key === "USD" || key === "TJS") return key;
  return null;
}

function detectDelimiter(text: string): "," | ";" {
  let commas = 0;
  let semicolons = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        i += 1;
        continue;
      }
      quoted = !quoted;
      continue;
    }
    if (quoted) continue;
    if (char === ",") commas += 1;
    else if (char === ";") semicolons += 1;
  }
  return semicolons > commas ? ";" : ",";
}

function splitCsvLine(line: string, delimiter: "," | ";"): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (char === delimiter && !quoted) {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells;
}

function looksLikeHeader(cells: string[]) {
  if (parseInteger(cells[0] ?? "") != null) return false;
  const hits = cells.filter((cell) => {
    const value = cell.trim().toLowerCase();
    return HEADER_WORDS.some((word) => value.includes(word));
  }).length;
  return hits >= 2;
}

function joinAreaAndPrice(parts: string[]): { area: string; price: string } | null {
  if (parts.length === 2) return { area: parts[0], price: parts[1] };
  if (parts.some((part) => !/^\d+$/.test(part))) return null;
  if (parts.length === 4 && parts[1].length <= 2 && parts[3].length <= 2) {
    return { area: `${parts[0]},${parts[1]}`, price: `${parts[2]},${parts[3]}` };
  }
  if (parts.length !== 3) return null;
  const [whole, middle, rest] = parts;
  const middleIsFraction = middle.length <= 2;
  const restIsFraction = rest.length <= 2;
  if (middleIsFraction && !restIsFraction) return { area: `${whole},${middle}`, price: rest };
  if (!middleIsFraction && restIsFraction) return { area: whole, price: `${middle},${rest}` };
  if (middleIsFraction && restIsFraction) {
    const priceIfAreaHasFraction = Number(rest);
    const priceIfPriceHasFraction = Number(`${middle}.${rest}`);
    if (priceIfPriceHasFraction > priceIfAreaHasFraction) return { area: whole, price: `${middle},${rest}` };
    return { area: `${whole},${middle}`, price: rest };
  }
  return null;
}

function alignColumns(cells: string[], delimiter: "," | ";"): string[] | null {
  const trimmed = [...cells];
  while (trimmed.length > 8 && trimmed[trimmed.length - 1] === "") trimmed.pop();
  if (trimmed.length === 8) return trimmed;
  if (delimiter !== "," || trimmed.length < 9 || currencyFromCell(trimmed[trimmed.length - 1] ?? "") == null) return null;
  const pair = joinAreaAndPrice(trimmed.slice(5, -1));
  if (!pair) return null;
  return [...trimmed.slice(0, 5), pair.area, pair.price, trimmed[trimmed.length - 1]];
}

function toImportRow(cells: string[]): UnitImportRow | null {
  if (cells.length !== 8) return null;
  const entrance = parseInteger(cells[0]);
  const floor = parseInteger(cells[1]);
  const unitNumber = cells[2].trim();
  const category = categoryFromCell(cells[3]);
  const rooms = parseInteger(cells[4]);
  const areaSqm = parseDecimal(cells[5]);
  const pricePerSqm = parseDecimal(cells[6]);
  const currency = currencyFromCell(cells[7]);
  if (entrance == null || entrance < 1 || floor == null || floor < 1 || !unitNumber || !category || rooms == null || rooms < 0 || areaSqm == null || areaSqm <= 0 || pricePerSqm == null || pricePerSqm <= 0 || !currency) {
    return null;
  }
  return { entrance, floor, unitNumber, category, rooms, areaSqm, pricePerSqm, currency };
}

function parseUnitsCsv(raw: string): { rows: UnitImportRow[]; skipped: number } {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const delimiter = detectDelimiter(text);
  const rows: UnitImportRow[] = [];
  let skipped = 0;
  let started = false;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (!started && /^sep\s*=/i.test(line.trim())) continue;
    const cells = splitCsvLine(line, delimiter).map((cell) => cell.trim());
    if (cells.every((cell) => cell === "")) continue;
    if (!started) {
      started = true;
      if (looksLikeHeader(cells)) continue;
    }
    const row = toImportRow(alignColumns(cells, delimiter) ?? []);
    if (!row) {
      skipped += 1;
      continue;
    }
    rows.push(row);
  }
  return { rows, skipped };
}

async function readCsvFile(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(bytes);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}

const UNIT_COLUMNS: DataColumn<UnitRow>[] = [
  {
    id: "n",
    header: "№",
    numeric: true,
    width: "64px",
    sortValue: (row) => row.n,
    footer: (rows) => String(rows.length),
    cell: (row) => row.n,
  },
  {
    id: "category",
    header: "Категория",
    sortValue: (row) => CATEGORY_LABEL[row.category],
    footer: () => "Итого",
    cell: (row) => CATEGORY_LABEL[row.category],
  },
  {
    id: "entrance",
    header: "Подъезд",
    numeric: true,
    width: "88px",
    sortValue: (row) => row.entrance,
    cell: (row) => row.entrance,
  },
  {
    id: "floor",
    header: "Этаж",
    numeric: true,
    width: "72px",
    sortValue: (row) => row.floor,
    cell: (row) => row.floor,
  },
  {
    id: "number",
    header: "Номер",
    numeric: true,
    width: "88px",
    sortValue: (row) => row.unitNumber,
    cell: (row) => row.unitNumber,
  },
  {
    id: "type",
    header: "Тип",
    width: "96px",
    sortValue: (row) => row.rooms,
    cell: (row) => roomType(row.rooms),
  },
  {
    id: "area",
    header: "Площадь",
    numeric: true,
    sortValue: (row) => row.areaSqm,
    footer: (rows) => formatArea(sum2(rows.map((row) => row.areaSqm))),
    cell: (row) => formatArea(row.areaSqm),
  },
  {
    id: "price",
    header: "Цена за м²",
    numeric: true,
    sortValue: (row) => row.pricePerSqm,
    cell: (row) => <Money value={row.pricePerSqm} currency={row.currency} />,
  },
  {
    id: "total",
    header: "Сумма",
    numeric: true,
    sortValue: (row) => unitTotal(row),
    footer: (rows) => {
      const parts: string[] = [];
      if (rows.some((row) => row.currency === "USD")) {
        parts.push(formatMoney(sum2(rows.filter((row) => row.currency === "USD").map((row) => unitTotal(row))), "USD"));
      }
      if (rows.some((row) => row.currency === "TJS")) {
        parts.push(formatMoney(sum2(rows.filter((row) => row.currency === "TJS").map((row) => unitTotal(row))), "TJS"));
      }
      return parts.join(" · ");
    },
    cell: (row) => <Money value={unitTotal(row)} currency={row.currency} />,
  },
  {
    id: "status",
    header: "Статус",
    width: "132px",
    sortValue: (row) => STATUS_LABEL[row.status],
    cell: (row) => <Badge tone={row.status}>{STATUS_LABEL[row.status]}</Badge>,
  },
];

export default function ProjectsPage() {
  const state = useDemo();
  const live = useDataMode() === "live";
  const can = useCan("projects");
  const [projectId, setProjectId] = useState("");
  const [blockId, setBlockId] = useState("");
  const [importHint, setImportHint] = useState(false);
  const [modal, setModal] = useState<"project" | "block" | "unit" | "import" | null>(null);
  const [commissionTarget, setCommissionTarget] = useState<Block | null>(null);
  const [commissioning, setCommissioning] = useState(false);
  const [commissionError, setCommissionError] = useState("");

  const blockOptions = state.blocks.filter((block) => !projectId || block.projectId === projectId);

  async function commissionBlock() {
    if (!commissionTarget || commissioning) return;
    setCommissioning(true);
    setCommissionError("");
    try {
      await apiPost(`/projects/blocks/${encodeURIComponent(commissionTarget.id)}/commission`, {});
      await refreshDomains(["structure"]);
      setCommissionTarget(null);
    } catch (error) {
      setCommissionError(reasonOf(error));
    } finally {
      setCommissioning(false);
    }
  }

  const groups = useMemo(() => {
    return state.projects
      .filter((project) => !projectId || project.id === projectId)
      .map((project) => ({
        project,
        blocks: state.blocks
          .filter((block) => block.projectId === project.id && (!blockId || block.id === blockId))
          .map((block) => ({
            block,
            units: state.units
              .filter((unit) => unit.blockId === block.id)
              .sort((a, b) => a.entrance - b.entrance || a.floor - b.floor || a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true }))
              .map((unit, index) => ({ ...unit, n: index + 1 })),
          })),
      }));
  }, [state.projects, state.blocks, state.units, projectId, blockId]);

  const visibleGroups = groups.filter((group) => group.blocks.length > 0 || !blockId);
  const visibleUnits = visibleGroups.flatMap((group) => group.blocks.flatMap((item) => item.units));
  const available = visibleUnits.filter((unit) => unit.status === "available").length;
  const selectedBlock = state.blocks.find((block) => block.id === blockId);
  const selectedBlockLabel = selectedBlock ? `${projectById(state, selectedBlock.projectId)?.name ?? "Объект"} · ${selectedBlock.name}` : "";

  function openImport() {
    if (!blockId) {
      setImportHint(true);
      return;
    }
    setImportHint(false);
    setModal("import");
  }

  return (
    <>
      <PageHeader
        title="Проекты"
        description={live ? "Объект → блок с этажами → помещения. Этажность задаёт разметку фасада." : "Жилые комплексы, блоки и помещения."}
        actions={
          can.create ? (
            <>
              <Button variant="secondary" onClick={() => setModal("project")}>
                + Объект
              </Button>
              <Button variant="secondary" disabled={state.projects.length === 0} onClick={() => setModal("block")}>
                + Блок
              </Button>
              <Button variant="secondary" disabled={state.blocks.length === 0} onClick={openImport}>
                Импорт CSV
              </Button>
              <Button variant="primary" disabled={state.blocks.length === 0} onClick={() => setModal("unit")}>
                + Помещение
              </Button>
            </>
          ) : null
        }
      />
      <KpiGrid
        items={[
          { label: "Объекты", value: String(visibleGroups.length) },
          { label: "Блоки", value: String(visibleGroups.reduce((acc, group) => acc + group.blocks.length, 0)) },
          { label: "Помещения", value: String(visibleUnits.length) },
          { label: "Свободно", value: String(available) },
        ]}
      />
      <FilterBar>
        <SelectField
          label="ЖК"
          className="w-64"
          value={projectId}
          onChange={(event) => {
            const next = event.target.value;
            setProjectId(next);
            if (blockId && !state.blocks.some((block) => block.id === blockId && (!next || block.projectId === next))) {
              setBlockId("");
            }
          }}
        >
          <option value="">Все</option>
          {state.projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Блок"
          className="w-64"
          value={blockId}
          onChange={(event) => {
            setBlockId(event.target.value);
            if (event.target.value) setImportHint(false);
          }}
        >
          <option value="">Все</option>
          {blockOptions.map((block) => (
            <option key={block.id} value={block.id}>
              {projectId ? block.name : `${projectById(state, block.projectId)?.name ?? ""} · ${block.name}`}
            </option>
          ))}
        </SelectField>
        {importHint && !blockId ? <p className="w-full text-[12px] text-bad-ink">Выберите один блок в фильтре, затем импортируйте CSV.</p> : null}
      </FilterBar>
      {visibleGroups.length === 0 ? (
        <div className="border border-line bg-surface px-3 py-8 text-center text-[13px] text-secondary" style={{ borderRadius: 2 }}>
          Нет объектов по фильтру
        </div>
      ) : (
        visibleGroups.map((group) => (
          <section key={group.project.id} className="mb-5">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold text-ink">{group.project.name}</h2>
              <span className="text-[13px] text-secondary">{group.project.address}</span>
              <Badge tone={group.project.status === "active" ? "sold" : "neutral"}>
                {group.project.status === "active" ? "Активный" : "Архив"}
              </Badge>
            </div>
            {group.blocks.length === 0 ? (
              <p className="text-[13px] text-secondary">Нет блоков</p>
            ) : (
              group.blocks.map(({ block, units }) => (
                <div key={block.id} className="mb-3">
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-[13px] text-secondary">
                    <span className="font-medium text-ink">
                      {group.project.name} → {block.name}
                    </span>
                    <Badge tone={block.constructionStatus === "commissioned" ? "sold" : "installment"}>
                      {block.constructionStatus === "commissioned" ? "Сдан" : "Строится"}
                    </Badge>
                    {block.delayDays > 0 ? (
                      <Badge tone="overdue">
                        <span className="num">+{block.delayDays} дн.</span>
                      </Badge>
                    ) : null}
                    <span>
                      <span className="num">{block.floors}</span> эт. · <span className="num">{block.entrances}</span> под. ·{" "}
                      {block.commissionedAt ? (
                        <>
                          сдан <span className="num">{formatDate(block.commissionedAt)}</span>
                        </>
                      ) : (
                        <>
                          сдача <span className="num">{formatDate(block.plannedCompletion)}</span>
                        </>
                      )}{" "}
                      · готовность <span className="num">{block.readinessPct}%</span> · помещений <span className="num">{units.length}</span>
                    </span>
                    {live && can.edit && block.constructionStatus === "building" ? (
                      <Button variant="secondary" className="ml-auto" onClick={() => setCommissionTarget(block)}>
                        Сдать блок
                      </Button>
                    ) : null}
                  </div>
                  <DataTable rows={units} columns={UNIT_COLUMNS} getRowId={(row) => row.id} empty="Нет помещений" />
                </div>
              ))
            )}
          </section>
        ))
      )}
      {modal === "project" ? <ProjectModal onClose={() => setModal(null)} /> : null}
      {modal === "block" ? <BlockModal projects={state.projects} presetProjectId={projectId} onClose={() => setModal(null)} /> : null}
      {modal === "unit" ? (
        <UnitModal
          blocks={state.blocks.map((block) => ({
            id: block.id,
            label: `${projectById(state, block.projectId)?.name ?? "Объект"} · ${block.name}`,
          }))}
          presetBlockId={blockId || blockOptions[0]?.id || state.blocks[0]?.id || ""}
          onClose={() => setModal(null)}
        />
      ) : null}
      {modal === "import" && blockId ? <ImportModal blockId={blockId} blockLabel={selectedBlockLabel} onClose={() => setModal(null)} /> : null}
      {commissionTarget ? (
        <Modal
          open
          title={`Сдать ${commissionTarget.name}`}
          onClose={() => {
            if (commissioning) return;
            setCommissionTarget(null);
            setCommissionError("");
          }}
          footer={
            <>
              <Button disabled={commissioning} onClick={() => setCommissionTarget(null)}>
                Отмена
              </Button>
              <Button variant="primary" disabled={commissioning} onClick={() => void commissionBlock()}>
                {commissioning ? "Перевожу…" : "Сдать блок"}
              </Button>
            </>
          }
        >
          <p className="text-[13px] leading-5 text-secondary">
            Блок получит статус «Сдан», готовность 100% и дату сдачи <span className="num">{formatDate(state.today)}</span>. По его
            помещениям станет доступно начисление квартплаты. Вернуть блок в стройку нельзя.
          </p>
          {commissionError ? (
            <p className="mt-2 border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink" style={{ borderRadius: 2 }} role="alert">
              {commissionError}
            </p>
          ) : null}
        </Modal>
      ) : null}
    </>
  );
}

function ProjectModal({ onClose }: { onClose: () => void }) {
  const actions = useDemoActions();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (saving) return;
    if (!name.trim() || !address.trim()) {
      setError("Укажите название и адрес.");
      return;
    }
    setSaving(true);
    const result = await actions.addProject({ name: name.trim(), address: address.trim() });
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open
      title="Новый объект"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={saving} onClick={submit}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <TextField label="Название" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
        <TextField label="Адрес" value={address} onChange={(event) => setAddress(event.target.value)} />
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}

function BlockModal({ projects, presetProjectId, onClose }: { projects: Project[]; presetProjectId: string; onClose: () => void }) {
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const [projectId, setProjectId] = useState(presetProjectId || projects[0]?.id || "");
  const [name, setName] = useState("");
  const [floors, setFloors] = useState("9");
  const [entrances, setEntrances] = useState("1");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (saving) return;
    const floorCount = parseInteger(floors);
    const entranceCount = parseInteger(entrances);
    if (!projectId || !name.trim() || floorCount == null || floorCount < 1 || entranceCount == null || entranceCount < 1) {
      setError("Укажите объект, название, этажи и подъезды.");
      return;
    }
    setSaving(true);
    const result = await actions.addBlock({ projectId, name: name.trim(), floors: floorCount, entrances: entranceCount });
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open
      title="Новый блок"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={saving} onClick={submit}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <SelectField label="ЖК" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </SelectField>
        <TextField label="Название" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label="Этажей" inputMode="numeric" value={floors} onChange={(event) => setFloors(event.target.value)} />
          <NumberField label="Подъездов" inputMode="numeric" value={entrances} onChange={(event) => setEntrances(event.target.value)} />
        </div>
        {live ? (
          <p className="text-[12px] leading-5 text-secondary">
            Число этажей задаёт разметку фасада: макет владельца разделится на столько же полос.
          </p>
        ) : null}
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}

function UnitModal({ blocks, presetBlockId, onClose }: { blocks: { id: string; label: string }[]; presetBlockId: string; onClose: () => void }) {
  const actions = useDemoActions();
  const [blockId, setBlockId] = useState(presetBlockId);
  const [entrance, setEntrance] = useState("1");
  const [floor, setFloor] = useState("1");
  const [unitNumber, setUnitNumber] = useState("");
  const [category, setCategory] = useState<UnitCategory>("apartment");
  const [rooms, setRooms] = useState("2");
  const [area, setArea] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (saving) return;
    const entranceNo = parseInteger(entrance);
    const floorNo = parseInteger(floor);
    const roomCount = parseInteger(rooms);
    const areaSqm = parseDecimal(area);
    const pricePerSqm = parseDecimal(price);
    if (!blockId || !unitNumber.trim() || entranceNo == null || entranceNo < 1 || floorNo == null || floorNo < 1 || roomCount == null || areaSqm == null || areaSqm <= 0 || pricePerSqm == null || pricePerSqm <= 0) {
      setError("Заполните блок, подъезд, этаж, номер, комнаты, площадь и цену.");
      return;
    }
    setSaving(true);
    const result = await actions.addUnit({
      blockId,
      entrance: entranceNo,
      floor: floorNo,
      unitNumber: unitNumber.trim(),
      category,
      rooms: roomCount,
      areaSqm,
      pricePerSqm,
      currency,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open
      title="Новое помещение"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={saving} onClick={submit}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Блок" className="sm:col-span-2" value={blockId} onChange={(event) => setBlockId(event.target.value)}>
          {blocks.map((block) => (
            <option key={block.id} value={block.id}>
              {block.label}
            </option>
          ))}
        </SelectField>
        <NumberField label="Подъезд" inputMode="numeric" value={entrance} onChange={(event) => setEntrance(event.target.value)} />
        <NumberField label="Этаж" inputMode="numeric" value={floor} onChange={(event) => setFloor(event.target.value)} />
        <TextField label="Номер" className="num" value={unitNumber} onChange={(event) => setUnitNumber(event.target.value)} autoFocus />
        <SelectField label="Категория" value={category} onChange={(event) => setCategory(event.target.value as UnitCategory)}>
          {(Object.keys(CATEGORY_LABEL) as UnitCategory[]).map((id) => (
            <option key={id} value={id}>
              {CATEGORY_LABEL[id]}
            </option>
          ))}
        </SelectField>
        <NumberField label="Комнат" inputMode="numeric" value={rooms} onChange={(event) => setRooms(event.target.value)} />
        <NumberField label="Площадь, м²" value={area} onChange={(event) => setArea(event.target.value)} />
        <NumberField label="Цена за м²" value={price} onChange={(event) => setPrice(event.target.value)} />
        <SelectField label="Валюта" value={currency} onChange={(event) => setCurrency(event.target.value as Currency)}>
          <option value="USD">USD</option>
          <option value="TJS">TJS</option>
        </SelectField>
        {error ? <p className="text-[12px] text-bad-ink sm:col-span-2">{error}</p> : null}
      </div>
    </Modal>
  );
}

function ImportModal({ blockId, blockLabel, onClose }: { blockId: string; blockLabel: string; onClose: () => void }) {
  const actions = useDemoActions();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [report, setReport] = useState<{ added: number; skipped: number } | null>(null);

  function replaceText(next: string) {
    setText(next);
    setError("");
    setReport(null);
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setFileName("");
      setError("Нужен файл .csv.");
      setReport(null);
      return;
    }
    setReading(true);
    setError("");
    try {
      replaceText((await readCsvFile(file)).replace(/^\uFEFF/, ""));
      setFileName(file.name);
    } catch {
      setFileName("");
      setError("Не удалось прочитать файл.");
      setReport(null);
    } finally {
      setReading(false);
    }
  }

  async function submit() {
    const parsed = parseUnitsCsv(text);
    if (parsed.rows.length === 0 && parsed.skipped === 0) {
      setError("Вставьте таблицу или выберите файл .csv.");
      setReport(null);
      return;
    }
    const result = await actions.importUnits({ blockId, rows: parsed.rows });
    if (!result.ok) {
      setReport(null);
      setError(result.reason);
      return;
    }
    setError("");
    setReport({ added: result.added, skipped: result.skipped + parsed.skipped });
  }

  return (
    <Modal
      open
      title="Импорт помещений"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={reading || report !== null} onClick={submit}>
            Импортировать
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <p className="text-[13px] text-secondary">
          Блок: <span className="font-medium text-ink">{blockLabel}</span>
        </p>
        <p className="text-[12px] leading-5 text-secondary">
          Колонки по порядку, заголовок необязателен: подъезд, этаж, номер, категория, комнат, площадь, цена за м², валюта. Разделитель — запятая или точка с запятой. Категория: apartment, penthouse, commercial, parking, storage. Валюта: USD или TJS. Дробь можно писать через запятую.
        </p>
        <div className="flex flex-col gap-1 text-[12px] text-secondary">
          <span>Файл .csv</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={reading} onClick={() => fileRef.current?.click()}>
              Выбрать файл
            </Button>
            <span className="text-[13px] text-ink">{fileName || "Файл не выбран"}</span>
          </div>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => void onFile(event)} />
        </div>
        <TextArea
          label="Текст"
          rows={8}
          spellCheck={false}
          value={text}
          placeholder={"1;2;901;apartment;2;45,5;1200;USD\n1;2;902;parking;0;13,5;620;TJS"}
          onChange={(event) => replaceText(event.target.value)}
        />
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
        {report ? (
          <p className="text-[13px] text-ink">
            Добавлено: <span className="num">{report.added}</span>. Пропущено: <span className="num">{report.skipped}</span>.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
