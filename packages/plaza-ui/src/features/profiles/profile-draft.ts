import {
  arrangeBento,
  CARD_BLOCKS,
  cardModel,
  DEFAULT_PROFILE_BLOCKS,
  HEADLINE_MAX,
  ORG_LEVEL_LABEL,
  type OwnProfile,
  type ProfileBlockData,
  type ProfileSettings,
  type BentoKey,
  type ProfileBlock,
  type ProfileView,
  snapRows,
  snapSpan,
} from "@plaza/contracts";

/** Who looks at the card: a colleague inside Space, or anyone on the public page. */
export type Audience = "colleagues" | "public";

export const settingsOf = (own: OwnProfile): ProfileSettings => ({
  headline: own.headline,
  bio: own.bio,
  links: own.links,
  accent: own.accent,
  layout: own.layout,
  blocks: own.blocks,
  indexable: own.indexable,
  theme: own.theme,
});

const blockOf = <K extends ProfileBlockData["key"]>(view: ProfileView, key: K) =>
  view.blocks.find((block): block is Extract<ProfileBlockData, { key: K }> & { on: boolean } => block.key === key);

/** The Space placement as plain words: `Supervisor, Logistik`. Empty when Space has nothing yet. */
export function suggestedHeadline(view: ProfileView): string {
  const placement = blockOf(view, "department");
  const place = placement?.departments[0] ?? placement?.division?.name;
  return [view.level ? ORG_LEVEL_LABEL[view.level] : null, place].filter(Boolean).join(", ").slice(0, HEADLINE_MAX);
}

/** A page nobody has written yet: no headline, bio or links. */
export const isBlank = (settings: ProfileSettings) =>
  settings.headline === "" && settings.bio === "" && settings.links.length === 0;

/** What the editor opens with. A new page starts with the headline Space's placement suggests. */
export function initialDraft(own: OwnProfile, view: ProfileView): ProfileSettings {
  const saved = settingsOf(own);
  return isBlank(saved) ? { ...saved, headline: suggestedHeadline(view) } : saved;
}

/** "Reset to my Space info": the headline from the placement and every block (order, switch, width) back to its default. */
export const resetDraft = (draft: ProfileSettings, view: ProfileView): ProfileSettings => ({
  ...draft,
  headline: suggestedHeadline(view),
  blocks: DEFAULT_PROFILE_BLOCKS.map((block) => ({ ...block })),
});

/**
 * The card as it would look after saving: the person's live data from Space with the draft laid
 * over it. The draft decides text, links, look, block order and each block's public switch.
 */
export function previewOf(
  view: ProfileView,
  draft: ProfileSettings,
  own: Pick<OwnProfile, "slug" | "is_public" | "public_url">,
): ProfileView {
  const blocks = draft.blocks.flatMap((block) => {
    const data = view.blocks.find((other) => other.key === block.key);
    if (!data) return [];
    const { w: _savedW, h: _savedH, ...rest } = data;
    return [
      {
        ...rest,
        on: block.on,
        ...(block.w === undefined ? {} : { w: block.w }),
        ...(block.h === undefined ? {} : { h: block.h }),
      },
    ];
  });
  return {
    ...view,
    slug: own.slug,
    is_public: own.is_public,
    public_url: own.public_url,
    headline: draft.headline.trim(),
    bio: draft.bio.trim(),
    links: draft.links.filter((link) => link.label.trim() !== "" && link.url.trim() !== ""),
    accent: draft.accent,
    layout: draft.layout,
    theme: draft.theme,
    blocks,
  };
}

/**
 * What `audience` sees. A public visitor gets only the blocks switched on, the photo only when its
 * switch is on, and no level: the same rule the server applies to `/@handle`. Never rely on this
 * for privacy: the server decides what leaves; this keeps the preview honest.
 */
export function forAudience(view: ProfileView, audience: Audience): ProfileView {
  if (audience === "colleagues") return view;
  const photo = blockOf(view, "avatar");
  const links = blockOf(view, "links");
  const { wrapped, ...rest } = view;
  return {
    ...rest,
    ...(wrapped && view.theme.role === "public" ? { wrapped: { ...wrapped, pending: null } } : {}),
    avatar_url: photo?.on ? photo.url : null,
    level: null,
    hold: null,
    links: links?.on ? view.links : [],
    blocks: view.blocks.filter((block) => block.on),
  };
}

/** Division, departments (each once) and email as short lines, for the "From Space" row of the editor. */
export function identityFacts(view: ProfileView): string[] {
  const card = cardModel({ ...view, avatarUrl: null, showEmpty: false });
  return [...card.placement, card.email].filter((part): part is string => !!part);
}

/* The bento editor's moves. The stored list keeps every block (header ones and cards switched off
 * too) in one order; the editor works on the cards switched on, which are the tiles of the public
 * page. A move reorders those tiles and leaves every other block in its slot, so nothing outside
 * the grid shifts. */

export const isCardBlock = (key: ProfileBlock["key"]): key is BentoKey =>
  (CARD_BLOCKS as readonly string[]).includes(key);

export type CardBlock = ProfileBlock & { key: BentoKey };

/** The tiles of the public page's bento, in order: card blocks switched on. */
export const shownCards = (blocks: readonly ProfileBlock[]): CardBlock[] =>
  blocks.filter((block): block is CardBlock => block.on && isCardBlock(block.key));

/** Card blocks switched off: the Add block tray. Colleagues in Space still see them. */
export const hiddenCards = (blocks: readonly ProfileBlock[]): CardBlock[] =>
  blocks.filter((block): block is CardBlock => !block.on && isCardBlock(block.key));

/** Move the tile `key` to `index` among the shown tiles (clamped). Unchanged list when it doesn't move. */
export function moveCard(blocks: readonly ProfileBlock[], key: BentoKey, index: number): ProfileBlock[] {
  const shown = shownCards(blocks);
  const from = shown.findIndex((block) => block.key === key);
  const to = Math.max(0, Math.min(shown.length - 1, Math.round(index)));
  if (from < 0 || from === to) return [...blocks];
  const order = [...shown];
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved!);
  let at = 0;
  return blocks.map((block) => (block.on && isCardBlock(block.key) ? order[at++]! : block));
}

/** One step earlier (-1) or later (1) among the shown tiles. */
export function nudgeCard(blocks: readonly ProfileBlock[], key: BentoKey, by: -1 | 1): ProfileBlock[] {
  const index = shownCards(blocks).findIndex((block) => block.key === key);
  return index < 0 ? [...blocks] : moveCard(blocks, key, index + by);
}

/** Which side of a tile a drop lands on. */
export type DropSide = "before" | "after";

/**
 * Where a tile dragged from shown index `from` ends up when dropped on the `side` of the tile at
 * `target`. Equal to `from` when the drop changes nothing (beside itself).
 */
export function dropIndex(from: number, target: number, side: DropSide): number {
  const slot = side === "before" ? target : target + 1;
  return slot > from ? slot - 1 : slot;
}

/**
 * A card's width on the 4-column grid and, when given, its height in rows, each snapped into its
 * `SECTION_SPANS` range. A height left out keeps what the card has.
 */
export const resizeCard = (blocks: readonly ProfileBlock[], key: BentoKey, w: number, h?: number): ProfileBlock[] =>
  blocks.map((block) =>
    block.key === key ? { ...block, w: snapSpan(key, w), ...(h === undefined ? {} : { h: snapRows(key, h) }) } : block,
  );

/** A card's size as the grid draws it: stored or initial, snapped into its ranges. */
export const sizeOf = (block: CardBlock): { w: number; h: number } => ({
  w: snapSpan(block.key, block.w),
  h: snapRows(block.key, block.h),
});

/**
 * "Auto arrange": every shown card gets the width and height `arrangeBento` picks, so each row of
 * the 4-column page is full and no card moves. `pinned` keeps that card's size (the one just
 * resized). Hidden and header blocks are untouched, and so is a card already at its size (no
 * explicit size is written just to say the same thing).
 */
export function arrangeCards(blocks: readonly ProfileBlock[], pinned?: BentoKey): ProfileBlock[] {
  const sizes = new Map(arrangeBento(shownCards(blocks), 4, pinned).map((size) => [size.key, size]));
  let changed = false;
  const next = blocks.map((block) => {
    const size = block.on && isCardBlock(block.key) ? sizes.get(block.key) : undefined;
    if (!size) return block;
    const now = sizeOf(block as CardBlock);
    if (now.w === size.w && now.h === size.h) return block;
    changed = true;
    return { ...block, w: size.w, h: size.h };
  });
  return changed ? next : [...blocks];
}

/** Whether the shown cards already fill every row as `arrangeCards` would. */
export const isArranged = (blocks: readonly ProfileBlock[]): boolean => {
  const shown = shownCards(blocks);
  const sizes = arrangeBento(shown, 4);
  return shown.every((block, i) => {
    const now = sizeOf(block);
    return now.w === sizes[i]!.w && now.h === sizes[i]!.h;
  });
};

/**
 * Switch a card on or off the public page. Hidden, it keeps its slot in the stored order (Space
 * still shows it there). Added back from the tray, it goes after the last shown tile, so it shows
 * up at the end of the grid where the owner is looking.
 */
export function setCardShown(blocks: readonly ProfileBlock[], key: BentoKey, on: boolean): ProfileBlock[] {
  const own = blocks.find((block) => block.key === key);
  if (!own || own.on === on) return [...blocks];
  if (!on) return blocks.map((block) => (block.key === key ? { ...block, on } : block));
  const rest = blocks.filter((block) => block.key !== key);
  const last = rest.reduce((at, block, index) => (block.on && isCardBlock(block.key) ? index : at), -1);
  rest.splice(last + 1, 0, { ...own, on });
  return rest;
}
