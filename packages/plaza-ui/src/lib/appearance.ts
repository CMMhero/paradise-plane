import { cleanAppearance, terangRona, type Appearance } from "@plaza/contracts";

/**
 * Space writes a person's look as attributes on `<html>` (`data-skema`, `data-font`, ...; a
 * factory value is no attribute). Inside Space those attributes are already there, so Plaza only
 * reads them (to snapshot for a paired screen) and never writes them. A paired screen has no
 * Space, so it writes the owner's saved snapshot with `applyAppearance`, and the Plaza-served CSS
 * (apps/web `space-tampilan.css`) does what Space's does with them.
 */

/** Preference key -> attribute. `tema` is `data-theme`; `rona` is a style variable, not an attribute. */
const ATTRIBUTES = {
  tema: "data-theme",
  skema: "data-skema",
  font: "data-font",
  gerak: "data-gerak",
  kepadatan: "data-kepadatan",
  ukuran_teks: "data-ukuran-teks",
  sudut: "data-sudut",
  pola: "data-pola",
} as const satisfies Partial<Record<keyof Appearance, string>>;

type Choice = keyof typeof ATTRIBUTES;
const CHOICES = Object.keys(ATTRIBUTES) as Choice[];

/** The look the page currently has, read from `<html>` (Space's own attributes inside Space). */
export function readAppearance(root: HTMLElement = document.documentElement): Appearance | null {
  const raw: Record<string, unknown> = {};
  for (const key of CHOICES) {
    const value = root.getAttribute(ATTRIBUTES[key]);
    if (value === null) continue;
    // next-themes writes `light`, `dark`, `custom`, `dark-contrast`: only dark or light is carried.
    raw[key] = key === "tema" ? (value.includes("dark") ? "dark" : "light") : value;
  }
  const rona = Number(root.style.getPropertyValue("--rona"));
  if (root.style.getPropertyValue("--rona") !== "" && Number.isInteger(rona)) raw.rona = rona;
  return cleanAppearance(raw);
}

/**
 * Write a snapshot onto `<html>`; returns the undo. `null` writes nothing, so the page keeps its
 * own light/dark choice. Missing keys are factory values and get no attribute.
 */
export function applyAppearance(
  appearance: Appearance | null | undefined,
  root: HTMLElement = document.documentElement,
): () => void {
  const parsed = cleanAppearance(appearance);
  if (!parsed) return () => {};
  const before = new Map<string, string | null>();
  const set = (name: string, value: string | null) => {
    if (!before.has(name)) before.set(name, root.getAttribute(name));
    if (value === null) root.removeAttribute(name);
    else root.setAttribute(name, value);
  };
  for (const key of CHOICES) {
    const value = parsed[key];
    if (key === "tema" && value === undefined) continue;
    set(ATTRIBUTES[key], value ?? null);
  }
  const styleBefore = { rona: root.style.getPropertyValue("--rona"), terang: root.style.getPropertyValue("--rona-l") };
  if (parsed.skema === "kustom" && parsed.rona !== undefined) {
    root.style.setProperty("--rona", String(parsed.rona));
    root.style.setProperty("--rona-l", String(terangRona(parsed.rona)));
  }
  return () => {
    for (const [name, value] of before) {
      if (value === null) root.removeAttribute(name);
      else root.setAttribute(name, value);
    }
    for (const [name, value] of [
      ["--rona", styleBefore.rona],
      ["--rona-l", styleBefore.terang],
    ] as const) {
      if (value === "") root.style.removeProperty(name);
      else root.style.setProperty(name, value);
    }
  };
}
