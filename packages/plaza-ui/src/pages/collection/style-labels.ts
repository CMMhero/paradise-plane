import type { StyleKind } from "./collection-model";

export const STYLE_TITLE: Record<StyleKind, string> = {
  border: "Avatar borders",
  name_style: "Name styles",
  card_style: "Card styles",
  background: "Backgrounds",
};

export const STYLE_SINGULAR: Record<StyleKind, string> = {
  border: "border",
  name_style: "name style",
  card_style: "card style",
  background: "background",
};

/** "Rina Wijaya" -> "RW"; one word -> its first two letters. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters = words.length === 1 ? words[0]!.slice(0, 2) : `${words[0]![0]}${words[words.length - 1]![0]}`;
  return letters.toUpperCase();
}

/** The names of the lobby look fields, for the Cosmetics groups. */
export function fieldTitle(field: string): string {
  const words = field.replace(/[_-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
