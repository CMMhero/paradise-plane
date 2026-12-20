import {
  catalogFor,
  isHostWidget,
  checkBoard,
  describeProblem,
  GRID_LIMITS,
  sizeAllowed,
  sizeOf,
  WIDGETS,
  type DeviceKind,
  type LayoutProblem,
  type LayoutTile,
  type Orientation,
  type StandbyBoard,
  type StandbyFeed,
  type StandbyLayout,
  type WidgetDef,
  type WidgetKey,
} from "@plaza/contracts";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Hint } from "../components/ui/tooltip";
import { useEmbedded } from "../features/lobby/apps/embedded";
import { useFeatures } from "../hooks/use-features";
import { cn } from "../lib/utils";
import type { SaveResult } from "./api";
import { Board } from "./board";
import { useHostWidgets } from "../host-widgets";
import { CatalogSheet } from "./catalog-sheet";
import { addWidget, applyOp, displayBounds, tidyBoard } from "./layout";
import { SizePicker } from "./size-picker";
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
  const [note, setNote] = useState<string | null>(null);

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
    const keep = sizeAllowed(widget, tile!.w, tile!.h);
    const size = keep ? { w: tile!.w, h: tile!.h } : sizeOf(def.defaultSize);
    if (keep) return patchTile({ widget, options: {} });
    // A size the new widget can't take goes through the grid like a resize, so nothing overlaps;
    // when the grid has no room the tile takes it anyway and the problem list says so.
    const swapped = layout.tiles.map((t) => (t.id === selected ? { ...t, widget, options: {} } : t));
    const next = applyOp(swapped, { kind: "resize", id: tile!.id, ...size }, bounds);
    setLayout({ ...layout, tiles: next ?? swapped.map((t) => (t.id === selected ? { ...t, ...size } : t)) });
  };
  const resize = (size: { w: number; h: number }) => {
    const next = tile ? applyOp(layout.tiles, { kind: "resize", id: tile.id, ...size }, bounds) : null;
    setNote(next ? null : "That size doesn't fit. Make room first, or add rows.");
    if (next) setLayout({ ...layout, tiles: next });
  };
  const tidyUp = () => {
    const next = tidyBoard(layout.tiles, bounds);
    setNote(next ? null : "Already tidy, or the widgets don't fit closer together.");
    if (next) setLayout({ ...layout, tiles: next });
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
            <Button
              key={o}
              type="button"
              variant="ghost"
              aria-pressed={orientation === o}
              className={cn(
                "h-auto rounded-md px-2 py-1.5 text-14 font-medium max-sm:h-auto max-sm:min-w-0",
                orientation === o ? "bg-surface-1 shadow-raised-100" : "text-secondary",
              )}
              onClick={() => {
                setOrientation(o);
                setSelected(null);
              }}
            >
              {o === "landscape" ? "Landscape" : "Portrait"}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Labeled label="Columns">
            <Select
              value={String(layout.grid.cols)}
              onValueChange={(v) => setLayout({ ...layout, grid: { ...layout.grid, cols: Number(v) } })}
            >
              <SelectTrigger className={inputClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {range(limits.cols.min, limits.cols.max).map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Labeled>
          <Labeled label="Rows">
            <Select
              value={String(layout.grid.rows)}
              onValueChange={(v) => setLayout({ ...layout, grid: { ...layout.grid, rows: Number(v) } })}
            >
              <SelectTrigger className={inputClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {range(limits.rows.min, limits.rows.max).map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Labeled>
        </div>

        {tile && def ? (
          <section className="flex flex-col gap-3 border-t pt-3" aria-label="Selected tile">
            <Labeled label="Widget">
              <Select value={tile.widget} onValueChange={(v) => setWidget(v as WidgetKey)}>
                <SelectTrigger className={inputClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {choices.map((key) => (
                    <SelectItem key={key} value={key}>
                      {WIDGETS[key].name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Labeled>
            <div className="flex flex-col gap-1">
              <span className="text-12 font-medium text-secondary">Size (columns × rows)</span>
              <SizePicker
                widget={tile.widget}
                value={tile}
                grid={layout.grid}
                label={def.name}
                onChange={resize}
                fits={(size) => applyOp(layout.tiles, { kind: "resize", id: tile.id, ...size }, bounds) !== null}
              />
            </div>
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
            Tap a tile to change it, or a + to add one. Drag a tile by its handle, resize it from a corner or edge to
            any size, or select it and use the arrow keys (Shift to resize).
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => setCatalogAt("anywhere")}>
            <Plus /> Add widget
          </Button>
          <Hint label="Pack every widget up and to the left, closing the gaps">
            <Button variant="outline" onClick={tidyUp}>
              <Sparkles /> Tidy
            </Button>
          </Hint>
        </div>
        {full && <p className="text-14 text-danger-primary">No free cell fits that widget. Make room first.</p>}
        {note && (
          <p role="status" className="text-14 text-secondary">
            {note}
          </p>
        )}

        <fieldset className="flex flex-col gap-2 border-t pt-3">
          <Label className="text-14 leading-normal">
            <Checkbox
              checked={draft.night !== null}
              onCheckedChange={(checked) =>
                update({ ...draft, night: checked === true ? { start: "21:00", end: "06:00" } : null })
              }
            />
            Dim and warm at night
          </Label>
          {draft.night && (
            <div className="grid grid-cols-2 gap-2">
              <Labeled label="From">
                <Input
                  type="time"
                  className={inputClass}
                  value={draft.night.start}
                  onChange={(e) => update({ ...draft, night: { ...draft.night!, start: e.target.value } })}
                />
              </Labeled>
              <Labeled label="Until">
                <Input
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
          <Label className="text-14 leading-normal font-regular">
            <Checkbox
              checked={draft.auto.when_charging}
              onCheckedChange={(checked) =>
                update({ ...draft, auto: { ...draft.auto, when_charging: checked === true } })
              }
            />
            When charging and untouched for a minute
          </Label>
          <Label htmlFor="board-idle-on" className="text-14 leading-normal font-regular">
            <Checkbox
              id="board-idle-on"
              checked={idleOn}
              onCheckedChange={(checked) =>
                update({ ...draft, auto: { ...draft.auto, idle_minutes: checked === true ? 5 : null } })
              }
            />
            After
            <Input
              type="number"
              min={1}
              max={240}
              disabled={!idleOn}
              aria-label="Idle minutes"
              className="h-8 w-16 rounded-md px-2 sm:h-8"
              value={draft.auto.idle_minutes ?? 5}
              onChange={(e) => update({ ...draft, auto: { ...draft.auto, idle_minutes: Number(e.target.value) } })}
            />
            idle minutes
          </Label>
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
