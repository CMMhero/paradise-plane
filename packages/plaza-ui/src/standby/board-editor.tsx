import {
  catalogFor,
  isHostWidget,
  checkBoard,
  describeProblem,
  GRID_LIMITS,
  sizeOf,
  WIDGETS,
  type DeviceKind,
  type LayoutProblem,
  type LayoutTile,
  type Orientation,
  type StandbyBoard,
  type StandbyFeed,
  type StandbyLayout,
  type TileSize,
  type WidgetDef,
  type WidgetKey,
} from "@plaza/contracts";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { useEmbedded } from "../features/lobby/apps/embedded";
import { useFeatures } from "../hooks/use-features";
import { cn } from "../lib/utils";
import type { SaveResult } from "./api";
import { Board } from "./board";
import { useHostWidgets } from "../host-widgets";
import { CatalogSheet } from "./catalog-sheet";
import { addWidget, applyOp, displayBounds } from "./layout";
import { inputClass, Labeled, TileSettings } from "./tile-settings";

const range = (min: number, max: number) => Array.from({ length: max - min + 1 }, (_, i) => min + i);

type EditorProps = {
  initial: StandbyBoard;
  kind: DeviceKind;
  now: Date;
  /** The orientation to open on: the screen's own when editing on it. */
  orientation: Orientation;
  onSave: (board: StandbyBoard) => Promise<SaveResult>;
  onDone: () => void;
  /** Live tile data for the preview, when the editor runs on the screen it edits. */
  feed?: StandbyFeed["tiles"] | null;
};

/** Edit a whole board: a layout per orientation, the night window and auto enter. */
export function BoardEditor({ initial, kind, now, orientation: start, onSave, onDone, feed = null }: EditorProps) {
  const [draft, setDraft] = useState(initial);
  const [orientation, setOrientation] = useState(start);
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [serverProblems, setServerProblems] = useState<LayoutProblem[] | "failed" | null>(null);

  const checked = checkBoard(draft, kind);
  const problems = checked.ok ? [] : checked.problems;
  const layout = draft.layouts[orientation];
  const limits = GRID_LIMITS[orientation];
  const tile = layout.tiles.find((t) => t.id === selected) ?? null;
  const features = useFeatures();
  const embedded = useEmbedded();
  const allow = (def: WidgetDef) => kind === "pribadi" || def.roomSafe;
  const hosted = useHostWidgets();
  const choices = catalogFor("display", features.isOn).filter(
    (key) => allow(WIDGETS[key]) && (!isHostWidget(key) || hosted[key] !== undefined),
  );
  const bounds = displayBounds(layout.grid);
  const [catalogAt, setCatalogAt] = useState<{ x: number; y: number } | null | "anywhere">(null);
  const [full, setFull] = useState(false);

  const update = (next: StandbyBoard) => {
    setDraft(next);
    setServerProblems(null);
  };
  const setLayout = (next: StandbyLayout) => update({ ...draft, layouts: { ...draft.layouts, [orientation]: next } });
  const patchTile = (patch: Partial<LayoutTile>) =>
    setLayout({ ...layout, tiles: layout.tiles.map((t) => (t.id === selected ? { ...t, ...patch } : t)) });

  const add = (widget: WidgetKey) => {
    const tiles = addWidget(
      layout.tiles,
      widget,
      bounds,
      catalogAt === "anywhere" ? undefined : (catalogAt ?? undefined),
    );
    setFull(!tiles);
    if (!tiles) return;
    setLayout({ ...layout, tiles });
    setSelected(tiles.find((t) => !layout.tiles.some((old) => old.id === t.id))?.id ?? null);
  };

  const setWidget = (widget: WidgetKey) => {
    const def: WidgetDef = WIDGETS[widget];
    const current = `${tile!.w}x${tile!.h}` as TileSize;
    patchTile({ widget, options: {}, ...sizeOf(def.sizes.includes(current) ? current : def.defaultSize) });
  };

  const save = async () => {
    if (!checked.ok) return;
    setSaving(true);
    try {
      const result = await onSave(checked.board);
      if (result.ok) onDone();
      else setServerProblems(result.problems ?? "failed");
    } catch {
      setServerProblems("failed");
    } finally {
      setSaving(false);
    }
  };

  const def: WidgetDef | null = tile ? WIDGETS[tile.widget] : null;
  const idleOn = draft.auto.idle_minutes !== null;

  return (
    <div className={cn("flex flex-col gap-4", !embedded && "lg:flex-row lg:items-start")}>
      <div className={cn("flex w-full justify-center", !embedded && "lg:flex-1")}>
        <div
          className={cn(
            "w-full overflow-hidden rounded-xl",
            orientation === "landscape" ? "aspect-[16/10]" : "aspect-[10/16] max-w-sm",
          )}
        >
          <Board
            layout={layout}
            feed={feed ? feed[orientation] : null}
            now={now}
            editing={{
              mode: "free",
              propose: (op) => applyOp(layout.tiles, op, bounds),
              onChange: (tiles) => setLayout({ ...layout, tiles }),
              selected,
              onSelect: setSelected,
              onEmpty: (x, y) => setCatalogAt({ x, y }),
            }}
          />
        </div>
      </div>

      <aside className={cn("flex flex-col gap-4 rounded-xl bg-layer-1 p-4 text-primary", !embedded && "lg:w-80")}>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-layer-2 p-1" role="group" aria-label="Orientation">
          {(["landscape", "portrait"] as const).map((o) => (
            <button
              key={o}
              type="button"
              aria-pressed={orientation === o}
              className={cn(
                "rounded-md px-2 py-1.5 text-14 font-medium",
                orientation === o ? "bg-surface-1 shadow-raised-100" : "text-secondary",
              )}
              onClick={() => {
                setOrientation(o);
                setSelected(null);
              }}
            >
              {o === "landscape" ? "Landscape" : "Portrait"}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Labeled label="Columns">
            <select
              className={inputClass}
              value={layout.grid.cols}
              onChange={(e) => setLayout({ ...layout, grid: { ...layout.grid, cols: Number(e.target.value) } })}
            >
              {range(limits.cols.min, limits.cols.max).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Rows">
            <select
              className={inputClass}
              value={layout.grid.rows}
              onChange={(e) => setLayout({ ...layout, grid: { ...layout.grid, rows: Number(e.target.value) } })}
            >
              {range(limits.rows.min, limits.rows.max).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Labeled>
        </div>

        {tile && def ? (
          <section className="flex flex-col gap-3 border-t pt-3" aria-label="Selected tile">
            <Labeled label="Widget">
              <select
                className={inputClass}
                value={tile.widget}
                onChange={(e) => setWidget(e.target.value as WidgetKey)}
              >
                {choices.map((key) => (
                  <option key={key} value={key}>
                    {WIDGETS[key].name}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="Size (columns × rows)">
              <select
                className={inputClass}
                value={`${tile.w}x${tile.h}`}
                onChange={(e) => patchTile(sizeOf(e.target.value as TileSize))}
              >
                {def.sizes.map((size) => (
                  <option key={size} value={size}>
                    {size.replace("x", " × ")}
                  </option>
                ))}
              </select>
            </Labeled>
            <TileSettings tile={tile} onChange={(options) => patchTile({ options })} feed={feed} />
            <div className="flex items-center gap-1">
              <Button
                size="icon"
                variant="outline"
                className="ml-auto"
                aria-label="Remove tile"
                onClick={() => {
                  setLayout({ ...layout, tiles: layout.tiles.filter((t) => t.id !== tile.id) });
                  setSelected(null);
                }}
              >
                <Trash2 />
              </Button>
            </div>
          </section>
        ) : (
          <p className="border-t pt-3 text-14 text-secondary">
            Tap a tile to change it, or a + to add one. Drag a tile by its handle, resize it from the corner, or select
            it and use the arrow keys (Shift to resize).
          </p>
        )}
        <Button variant="outline" onClick={() => setCatalogAt("anywhere")}>
          <Plus /> Add widget
        </Button>
        {full && <p className="text-14 text-danger-primary">No free cell fits that widget. Make room first.</p>}

        <fieldset className="flex flex-col gap-2 border-t pt-3">
          <label className="flex items-center gap-2 text-14 font-medium">
            <input
              type="checkbox"
              checked={draft.night !== null}
              onChange={(e) => update({ ...draft, night: e.target.checked ? { start: "21:00", end: "06:00" } : null })}
            />
            Dim and warm at night
          </label>
          {draft.night && (
            <div className="grid grid-cols-2 gap-2">
              <Labeled label="From">
                <input
                  type="time"
                  className={inputClass}
                  value={draft.night.start}
                  onChange={(e) => update({ ...draft, night: { ...draft.night!, start: e.target.value } })}
                />
              </Labeled>
              <Labeled label="Until">
                <input
                  type="time"
                  className={inputClass}
                  value={draft.night.end}
                  onChange={(e) => update({ ...draft, night: { ...draft.night!, end: e.target.value } })}
                />
              </Labeled>
            </div>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-2 border-t pt-3">
          <legend className="sr-only">Start by itself</legend>
          <p className="text-14 font-medium">Start by itself</p>
          <label className="flex items-center gap-2 text-14">
            <input
              type="checkbox"
              checked={draft.auto.when_charging}
              onChange={(e) => update({ ...draft, auto: { ...draft.auto, when_charging: e.target.checked } })}
            />
            When charging and untouched for a minute
          </label>
          <label className="flex items-center gap-2 text-14">
            <input
              type="checkbox"
              checked={idleOn}
              onChange={(e) => update({ ...draft, auto: { ...draft.auto, idle_minutes: e.target.checked ? 5 : null } })}
            />
            After
            <input
              type="number"
              min={1}
              max={240}
              disabled={!idleOn}
              aria-label="Idle minutes"
              className="h-8 w-16 rounded-md border bg-surface-1 px-2 text-14 disabled:opacity-50"
              value={draft.auto.idle_minutes ?? 5}
              onChange={(e) => update({ ...draft, auto: { ...draft.auto, idle_minutes: Number(e.target.value) } })}
            />
            idle minutes
          </label>
          <p className="text-12 text-secondary">
            Charging works where the browser reports it (Android Chrome, Chrome and Edge on laptops).
          </p>
        </fieldset>

        {(problems.length > 0 || serverProblems) && (
          <ul className="flex flex-col gap-1 text-14 text-danger-primary" role="alert">
            {problems.map((problem, i) => (
              <li key={i}>{describeProblem(problem, draft)}</li>
            ))}
            {serverProblems === "failed" && <li>Couldn't save. Check the connection and try again.</li>}
            {Array.isArray(serverProblems) &&
              serverProblems.map((problem, i) => <li key={`s${i}`}>{describeProblem(problem, draft)}</li>)}
          </ul>
        )}

        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onDone}>
            Cancel
          </Button>
          <Button className="flex-1" disabled={!checked.ok || saving} onClick={() => void save()}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </aside>
      <CatalogSheet
        open={catalogAt !== null}
        onOpenChange={(open) => !open && setCatalogAt(null)}
        surface="display"
        allow={allow}
        present={new Set(layout.tiles.map((t) => t.widget))}
        onPick={add}
      />
    </div>
  );
}
