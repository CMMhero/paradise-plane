import {
  checkBoard,
  describeProblem,
  GRID_LIMITS,
  sizeOf,
  WIDGET_KEYS,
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
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Trash2 } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";
import type { SaveResult } from "./api";
import { Board } from "./board";
import { RadioRoomField } from "./radio-widget";

type Field = { key: string; label: string; kind: "number" | "string" | "boolean" | "radio-room"; integer: boolean };

/** Form fields straight from a widget's options schema, so a new option needs no editor change. */
function optionFields(def: WidgetDef): Field[] {
  return Object.entries(def.options.shape).flatMap(([key, schema]): Field[] => {
    const inner = schema instanceof z.ZodDefault ? schema.unwrap() : schema;
    const label: string = schema.description ?? key;
    if (inner instanceof z.ZodBoolean) return [{ key, label, kind: "boolean", integer: false }];
    if (inner instanceof z.ZodNumber) return [{ key, label, kind: "number", integer: inner.format === "safeint" }];
    if (inner instanceof z.ZodString)
      return [{ key, label, kind: schema.meta()?.input === "radio-room" ? "radio-room" : "string", integer: false }];
    return [];
  });
}

const inputClass = "h-9 w-full rounded-md border bg-surface-1 px-2 text-14";
const range = (min: number, max: number) => Array.from({ length: max - min + 1 }, (_, i) => min + i);

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-12 font-medium text-secondary">
      {label}
      {children}
    </label>
  );
}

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
  const choices = WIDGET_KEYS.filter((key) => kind === "pribadi" || WIDGETS[key].roomSafe);

  const update = (next: StandbyBoard) => {
    setDraft(next);
    setServerProblems(null);
  };
  const setLayout = (next: StandbyLayout) => update({ ...draft, layouts: { ...draft.layouts, [orientation]: next } });
  const patchTile = (patch: Partial<LayoutTile>) =>
    setLayout({ ...layout, tiles: layout.tiles.map((t) => (t.id === selected ? { ...t, ...patch } : t)) });

  const addAt = (x: number, y: number) => {
    const widget = choices.find((key) => (WIDGETS[key] as WidgetDef).sizes.includes("1x1")) ?? "clock";
    const id = `${widget}-${Date.now().toString(36)}`;
    setLayout({ ...layout, tiles: [...layout.tiles, { id, widget, x, y, w: 1, h: 1, options: {} }] });
    setSelected(id);
  };

  const setWidget = (widget: WidgetKey) => {
    const def: WidgetDef = WIDGETS[widget];
    const current = `${tile!.w}x${tile!.h}` as TileSize;
    patchTile({ widget, options: {}, ...sizeOf(def.sizes.includes(current) ? current : def.defaultSize) });
  };

  const move = (dx: number, dy: number) => {
    if (!tile) return;
    const x = Math.min(Math.max(0, tile.x + dx), layout.grid.cols - tile.w);
    const y = Math.min(Math.max(0, tile.y + dy), layout.grid.rows - tile.h);
    patchTile({ x, y });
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
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <div className="flex w-full justify-center lg:flex-1">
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
            editing={{ selected, onTile: setSelected, onEmpty: addAt }}
          />
        </div>
      </div>

      <aside className="flex flex-col gap-4 rounded-xl border bg-layer-1 p-4 text-primary lg:w-80">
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
                    {WIDGETS[key].source.kind === "coming_soon" ? " (coming soon)" : ""}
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
            {optionFields(def).map((field) => {
              const value = (tile.options[field.key] ??
                (def.options.parse({}) as Record<string, unknown>)[field.key]) as string | number | boolean;
              const set = (next: unknown) => patchTile({ options: { ...tile.options, [field.key]: next } });
              if (field.kind === "radio-room")
                return (
                  <Labeled key={field.key} label={field.label}>
                    <RadioRoomField className={inputClass} value={String(value)} onChange={set} feed={feed} />
                  </Labeled>
                );
              return field.kind === "boolean" ? (
                <label key={field.key} className="flex items-center gap-2 text-14">
                  <input type="checkbox" checked={Boolean(value)} onChange={(e) => set(e.target.checked)} />
                  {field.label}
                </label>
              ) : (
                <Labeled key={field.key} label={field.label}>
                  <input
                    className={inputClass}
                    type={field.kind === "number" ? "number" : "text"}
                    step={field.kind === "number" ? (field.integer ? 1 : "any") : undefined}
                    value={String(value)}
                    onChange={(e) => set(field.kind === "number" ? Number(e.target.value) : e.target.value)}
                  />
                </Labeled>
              );
            })}
            <div className="flex items-center gap-1">
              <Button size="icon" variant="outline" aria-label="Move left" onClick={() => move(-1, 0)}>
                <ArrowLeft />
              </Button>
              <Button size="icon" variant="outline" aria-label="Move up" onClick={() => move(0, -1)}>
                <ArrowUp />
              </Button>
              <Button size="icon" variant="outline" aria-label="Move down" onClick={() => move(0, 1)}>
                <ArrowDown />
              </Button>
              <Button size="icon" variant="outline" aria-label="Move right" onClick={() => move(1, 0)}>
                <ArrowRight />
              </Button>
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
          <p className="border-t pt-3 text-14 text-secondary">Tap a tile to change it, or a + to add one.</p>
        )}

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
    </div>
  );
}
