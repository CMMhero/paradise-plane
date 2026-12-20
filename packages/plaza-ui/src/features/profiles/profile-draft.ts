import {
  cardModel,
  DEFAULT_PROFILE_BLOCKS,
  HEADLINE_MAX,
  ORG_LEVEL_LABEL,
  type OwnProfile,
  type ProfileBlockData,
  type ProfileSettings,
  type ProfileView,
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
    const { w: _saved, ...rest } = data;
    return [{ ...rest, on: block.on, ...(block.w === undefined ? {} : { w: block.w }) }];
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
  return {
    ...view,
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
