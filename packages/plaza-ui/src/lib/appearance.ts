import { APPEARANCE_ATTRIBUTES, appearanceDom, cleanAppearance, type Appearance } from "@plaza/contracts";

/**
 * Space writes a person's look as attributes on `<html>` (`data-skema`, `data-font`, ...; a
 * factory value is no attribute). Inside Space those attributes are already there, so Plaza only
 * reads them (to snapshot for a paired screen) and never writes them. A paired screen has no
 * Space, so it writes the owner's saved snapshot with `applyAppearance`, and the Plaza-served CSS
 * (`space-look.css` in the contracts package) does what Space's does with them.
 */

const CHOICES = Object.keys(APPEARANCE_ATTRIBUTES) as (keyof typeof APPEARANCE_ATTRIBUTES)[];

/** The look the page currently has, read from `<html>` (Space's own attributes inside Space). */
export function readAppearance(root: HTMLElement = document.documentElement): Appearance | null {
  const raw: Record<string, unknown> = {};
  for (const key of CHOICES) {
    const value = root.getAttribute(APPEARANCE_ATTRIBUTES[key]);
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
  if (!cleanAppearance(appearance)) return () => {};
  const { attributes, style } = appearanceDom(appearance);
  const undo: (() => void)[] = [];
  for (const [name, value] of Object.entries(attributes)) {
    const before = root.getAttribute(name);
    undo.push(() => (before === null ? root.removeAttribute(name) : root.setAttribute(name, before)));
    if (value === null) root.removeAttribute(name);
    else root.setAttribute(name, value);
  }
  for (const [name, value] of Object.entries(style)) {
    const before = root.style.getPropertyValue(name);
    undo.push(() => (before === "" ? root.style.removeProperty(name) : root.style.setProperty(name, before)));
    if (value === null) root.style.removeProperty(name);
    else root.style.setProperty(name, value);
  }
  return () => undo.forEach((fn) => fn());
}
