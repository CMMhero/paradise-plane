import { DEFAULT_STYLES, type CollectionMe, type EquippedStyles } from "@plaza/contracts";
import type { ViewItem } from "../../../pages/collection/collection-model";
import type { PreviewSubject } from "../../../pages/collection/item-preview";

/** What the profile can be dressed with, in tab order. All of it is worn through the Collection's equip API. */
export const STYLE_PARTS = ["border", "name_style", "title", "card_style", "background"] as const;
export type StylePart = (typeof STYLE_PARTS)[number];

export const PART_LABEL: Record<StylePart, string> = {
  border: "Border",
  name_style: "Name style",
  title: "Title",
  card_style: "Card frame",
  background: "Background",
};

/** The Collection lists titles without the empty choice; here you can take one off. */
const NO_TITLE: ViewItem = {
  id: DEFAULT_STYLES.title,
  name: "No title",
  rarity: "common",
  owned: true,
  equipped: false,
  rules: [],
  requirement: "Free",
  seasons: [],
  grandfathered: false,
  animated: false,
};

/** Everything there is for `part`, by the id the equip API takes: what the person has first, locked ones after. */
export function partItems(me: CollectionMe, part: StylePart): ViewItem[] {
  const all: ViewItem[] =
    part === "title"
      ? [
          { ...NO_TITLE, equipped: me.equipped.title === NO_TITLE.id },
          ...me.cosmetics.filter((item) => item.field === "title").map((item) => ({ ...item, id: item.value })),
        ]
      : me[part];
  return [...all.filter((item) => item.owned), ...all.filter((item) => !item.owned)];
}

export const partSubject = (part: StylePart, id: string): PreviewSubject =>
  part === "title" ? { kind: "look", id: `title:${id}` } : { kind: part, id };

/** `me` as it reads once `id` is worn, so the Collection agrees before the server has answered. */
export function withWorn(me: CollectionMe, part: StylePart, id: string): CollectionMe {
  const equipped = { ...me.equipped, [part]: id } as EquippedStyles;
  if (part === "title")
    return {
      ...me,
      equipped,
      cosmetics: me.cosmetics.map((item) => (item.field === "title" ? { ...item, equipped: item.value === id } : item)),
    };
  return { ...me, equipped, [part]: me[part].map((item) => ({ ...item, equipped: item.id === id })) };
}
