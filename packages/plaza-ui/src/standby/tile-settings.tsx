import { WIDGETS, type LayoutTile, type StandbyFeed, type WidgetDef } from "@plaza/contracts";
import { z } from "zod";
import { Checkbox } from "../components/ui/checkbox";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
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

/** Sizes a field in a tile or board form; the rest comes from Input / SelectTrigger. */
export const inputClass = "h-9 rounded-md px-2";

export function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Label className="flex-col items-stretch gap-1 text-12 leading-normal text-secondary">
      {label}
      {children}
    </Label>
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
          <Label key={field.key} className="text-14 leading-normal font-regular">
            <Checkbox checked={Boolean(value)} onCheckedChange={(checked) => set(checked === true)} />
            {field.label}
          </Label>
        ) : (
          <Labeled key={field.key} label={field.label}>
            <Input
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
