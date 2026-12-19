import { WIDGETS, type LayoutTile, type StandbyFeed, type WidgetDef } from "@plaza/contracts";
import { z } from "zod";
import { RadioRoomField } from "./radio-widget";

type Field = { key: string; label: string; kind: "number" | "string" | "boolean" | "radio-room"; integer: boolean };

/** Form fields straight from a widget's options schema, so a new option needs no editor change. */
export function optionFields(def: WidgetDef): Field[] {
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

export const hasSettings = (tile: LayoutTile) => optionFields(WIDGETS[tile.widget]).length > 0;

export const inputClass = "h-9 w-full rounded-md border bg-surface-1 px-2 text-14";

export function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-12 font-medium text-secondary">
      {label}
      {children}
    </label>
  );
}

/** A tile's own settings, such as the weekly goal targets or the weather's place. */
export function TileSettings({
  tile,
  onChange,
  feed = null,
}: {
  tile: LayoutTile;
  onChange: (options: Record<string, unknown>) => void;
  feed?: StandbyFeed["tiles"] | null;
}) {
  const def: WidgetDef = WIDGETS[tile.widget];
  const defaults = def.options.parse({}) as Record<string, unknown>;
  const problems = def.options.safeParse(tile.options);
  return (
    <div className="flex flex-col gap-3">
      {optionFields(def).map((field) => {
        const value = (tile.options[field.key] ?? defaults[field.key]) as string | number | boolean;
        const set = (next: unknown) => onChange({ ...tile.options, [field.key]: next });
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
      {!problems.success && (
        <p className="text-12 text-danger-primary" role="alert">
          {problems.error.issues.map((issue) => `${String(issue.path[0] ?? "")}: ${issue.message}`).join(". ")}
        </p>
      )}
    </div>
  );
}
