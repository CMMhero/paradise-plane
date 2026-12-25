import { bentoPlacements, type BentoKey, type BentoPlacement } from "./profile-bento.ts";
import {
  bannerPaint,
  DEFAULT_PROFILE_THEME,
  type BannerPaint,
  type ProfileCardStyle,
  type ProfileTheme,
} from "./profile-theme.ts";
import {
  accentColours,
  type ProfileAccent,
  type ProfileBlockData,
  type ProfileLayout,
  type ProfileLink,
} from "./profiles.ts";
import { TIER_LABEL } from "./public.ts";
import { CLASS_FLOORS, FLANGE_CLASSES } from "./xp.ts";
import { PERSONA_ABOUT, PERSONAS, type PersonaId, type ProfileWrapped } from "./wrapped.ts";
import { iconHostOf, SOCIAL_PLATFORMS, socialAccount, type SocialPlatform } from "./social-links.ts";

/**
 * The profile card, decided once. The public page (server-rendered HTML) and the card inside
 * Space (React) both draw from this, so they can't drift: what is in the header and in what order,
 * which blocks become sections and what each says, how big the photo and cover are. A renderer
 * only turns the model into markup. `profile-card-model.test.ts` fixes the output.
 *
 * Header order: photo, display name (styled) with the Wrapped role beside it, full name, email, division and department chips
 * (each once), headline, level with its XP bar, bio. Email, division and department are header
 * lines, not sections. Every other block is a card in a bento grid (`profile-bento.ts`), each with
 * its place at every width: stat tiles (streak, season, level, cards) one column wide, achievements
 * and collection side by side, then the showcase cards, trophies and the rest.
 */

const graphemes = new Intl.Segmenter("id", { granularity: "grapheme" });

export const cardInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => graphemes.segment(word)[Symbol.iterator]().next().value?.segment ?? "")
    .join("")
    .toUpperCase() || "?";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const seasonLabel = (season: string) => {
  const [year, month] = season.split("-");
  return `${MONTHS[Number(month) - 1] ?? month} ${year}`;
};

const days = (count: number) => `${count} ${count === 1 ? "day" : "days"}`;
const items = (count: number) => `${count} ${count === 1 ? "item" : "items"}`;

type Of<K extends ProfileBlockData["key"]> = Extract<ProfileBlockData, { key: K }>;

/** A link as the card shows it: a social account reads `@marvel` on its platform, any other link its label and site. */
export type CardLink = {
  url: string;
  /** The words on the chip: the account (`@marvel`) for a social link, else the owner's label. */
  primary: string;
  /** The smaller line: the platform (`Instagram`) or the site's host (`paradiseperkasa.com`). */
  secondary: string;
  /** The owner's label, for the accessible name when `primary` is the account. */
  label: string;
  platform: SocialPlatform | null;
  /** The cached favicon on Plaza's own origin, or null for the generic link icon. */
  icon: string | null;
};

/** Medal colour per tier: bronze, silver, gold. The Collection's medals use the same. */
export const TIER_COLOUR: Readonly<Record<number, string>> = { 40: "#c98a55", 80: "#b9c2cf", 160: "#f2c14e" };
export type MedalTone = "bronze" | "silver" | "gold";
export const toneOfTier = (tier: number): MedalTone => (tier >= 160 ? "gold" : tier >= 80 ? "silver" : "bronze");
export const toneOfPlace = (place: number): MedalTone => (place === 1 ? "gold" : place === 2 ? "silver" : "bronze");
/** The colour of a tone, for renderers. */
export const TONE_COLOUR: Readonly<Record<MedalTone, string>> = {
  bronze: TIER_COLOUR[40]!,
  silver: TIER_COLOUR[80]!,
  gold: TIER_COLOUR[160]!,
};

/** One achievement on the shelf: one medal per achievement, at the best tier held. */
export type CardMedal = { code: string; emoji: string; name: string; tier: string; tone: MedalTone; pinned: boolean };

/** How many medals show before the rest fold under "n more". */
export const MEDALS_SHOWN = 9;

/** The stat tiles: one big value, a line under it, and a bar when there is a goal to fill. */
export type StatKey = "streak" | "xp" | "level" | "cards_owned";
export const STAT_KEYS: readonly StatKey[] = ["streak", "xp", "level", "cards_owned"];

type SectionBody =
  | {
      key: "achievements";
      title: string;
      medals: CardMedal[];
      /** Medals shown before the rest fold away (`MEDALS_SHOWN`, or all when only a few more). */
      shown: number;
      /** "14 achievements · 3 gold" */
      summary: string;
      empty: boolean;
    }
  | {
      key: StatKey;
      title: string;
      value: string;
      detail: string;
      /** 0 to 1 toward the next step, or null when the tile has no goal. */
      progress: number | null;
      /** The bar in words, for screen readers. */
      progressLabel: string | null;
    }
  | {
      key: "collection";
      title: string;
      /** Completion rings, in this order: cards, styles, looks, achievements. */
      rings: { id: string; label: string; owned: number; total: number; share: number }[];
      facts: { label: string; value: string }[];
      summary: string;
    }
  | {
      key: "cards";
      title: string;
      /** "12 of 585 cards", or how many show when the server sent no count. */
      summary: string;
      /** No card to show: colleagues see the card with a line saying so; the public page drops it. */
      empty: boolean;
      /** Pinned cards first, then the rarest. `rarityLabel` is the rarity as a word ("Legendary"). */
      cards: {
        id: string;
        name: string;
        rarity: string;
        rarityLabel: string;
        finish: string;
        art: string;
        label: string;
      }[];
    }
  | { key: "trophies"; title: string; trophies: { label: string; detail: string; tone: MedalTone }[] }
  | {
      key: "recent";
      title: string;
      items: { code: string; emoji: string; name: string; tier: string; tone: MedalTone; date: string }[];
    }
  | {
      key: "seasons";
      title: string;
      rows: { season: string; label: string; xp: string; rank: string; current: boolean }[];
    }
  | { key: "about"; title: string; text: string }
  | {
      key: "heatmap";
      title: string;
      caption: string;
      label: string;
      /**
       * 0 for none up to 4, or -1 for a day after today (drawn blank). Monday first, columns of 7.
       * `weekend` marks Saturday and Sunday; `title` is the day in words for a tooltip.
       */
      cells: { date: string; level: number; count: number; weekend: boolean; title: string }[];
    }
  | { key: "links"; title: string; links: CardLink[] };

/** The Wrapped role beside the name. */
export type CardRole = {
  persona: PersonaId;
  year: number;
  /** "Sprinter · 2026" */
  label: string;
  about: string;
  why: string;
  /** Roles of the years before, newest first. */
  earlier: { persona: PersonaId; year: number; label: string }[];
};

/** A card in the bento, with its place (columns and rows) at 4, 2 and 1 columns. */
export type CardSection = SectionBody & { place: BentoPlacement };

export type CardModel = {
  layout: ProfileLayout;
  accent: { key: ProfileAccent; color: string; soft: string };
  /** `none` for the minimal layout, `tall` for bold. */
  cover: "none" | "short" | "tall";
  /** What the cover draws: colours, and the Space cover photo on top when the banner shows it. */
  banner: BannerPaint;
  cardStyle: ProfileCardStyle;
  avatar: { url: string | null; initials: string; size: "lg" | "sm"; ring: boolean };
  /** The full name: the page title and the photo's alt text. */
  name: string;
  /** The big styled name: the Space display name, or the full name without one. */
  displayName: string;
  /** The full name under the display name, when it says something the display name doesn't. */
  fullName: string | null;
  /** The role of their newest Wrapped, or null: none yet, or the owner hides it. */
  role: CardRole | null;
  /** The year of the owner's unwatched Wrapped, to invite them instead of giving the role away. */
  rolePending: number | null;
  /** Level chip and XP bar in the header, from the level block. */
  level: { level: number; progress: number; caption: string } | null;
  email: string | null;
  /** Division first, then departments; each named once. */
  placement: string[];
  headline: string;
  bio: string;
  linkStyle: "soft" | "outline" | "solid";
  sections: CardSection[];
};

export type CardInput = {
  name: string;
  /** The Space display name; the styled name on the card. Falls back to `name`. */
  displayName?: string | undefined;
  headline: string;
  bio: string;
  links: readonly ProfileLink[];
  accent: ProfileAccent;
  layout: ProfileLayout;
  theme?: ProfileTheme;
  /** Space cover photo, already checked safe; shown when the banner asks for it. */
  coverUrl?: string | null;
  /** Cached favicon per link host (`iconHostOf`). */
  linkIcons?: Readonly<Record<string, string>>;
  /** The Wrapped roles this audience may see; `theme.role` "off" hides them here too (the owner's own page). */
  wrapped?: ProfileWrapped | undefined;
  /** Shown when set; null falls back to initials. The caller decides who may see a photo. */
  avatarUrl: string | null;
  /**
   * The blocks this audience gets, in the owner's order, with the owner's card sizes. Header
   * blocks are read from here; the links card shows only while its block is here.
   */
  blocks: readonly (ProfileBlockData & { w?: number; h?: number })[];
  /** Colleagues see a "No achievements yet" card; a public page drops an empty one. */
  showEmpty: boolean;
};

/** A day's shade on the heatmap, 0 (none) to 4, like GitHub's contribution graph. Every renderer uses this. */
export const heatLevel = (count: number) => (count <= 0 ? 0 : count === 1 ? 1 : count <= 2 ? 2 : count <= 4 ? 3 : 4);

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** `2026-12-19` as `Sat 19 Dec 2026`, read in UTC. */
export const heatDay = (iso: string) => `${WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]} ${shortDate(iso)}`;
/** Saturday or Sunday, read in UTC. */
export const isWeekend = (iso: string) => {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
};

const RARITY_WORD: Readonly<Record<string, string>> = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
  mythic: "Mythic",
};
const rarityWord = (rarity: string) => RARITY_WORD[rarity] ?? rarity.charAt(0).toUpperCase() + rarity.slice(1);

function cardLink(link: ProfileLink, icons: Readonly<Record<string, string>>): CardLink {
  const social = socialAccount(link.url);
  const host = iconHostOf(link.url);
  return {
    url: link.url,
    primary: social ? social.username : link.label,
    secondary: social ? SOCIAL_PLATFORMS[social.platform] : (host ?? ""),
    label: link.label,
    platform: social?.platform ?? null,
    icon: (host && icons[host]) || null,
  };
}

const number = (value: number) => value.toLocaleString("en-US");
const share = (owned: number, total: number) => (total <= 0 ? 0 : Math.min(1, Math.max(0, owned / total)));
const ORDINAL = ["", "1st", "2nd", "3rd"];
const placeWord = (place: number) => `${ORDINAL[place] ?? `${place}th`} place`;

/** `2026-12-21T…` as `21 Dec 2026`, read in UTC so every renderer and test agrees. */
export const shortDate = (iso: string) => {
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${Number(day)} ${MONTHS[Number(month) - 1] ?? month} ${year}`;
};

const COLLECTION_PART_LABEL = { cards: "Cards", styles: "Styles", looks: "Looks", achievements: "Achievements" };

function section(
  data: ProfileBlockData,
  input: Pick<CardInput, "showEmpty" | "links" | "linkIcons" | "bio">,
): SectionBody | null {
  const { showEmpty } = input;
  switch (data.key) {
    case "achievements": {
      if (data.held.length === 0 && !showEmpty) return null;
      const pinned = new Set(data.pinned.map((badge) => badge.code));
      // Pins first, then gold before silver before bronze, each in catalog order.
      const rest = data.held.filter((badge) => !pinned.has(badge.code)).sort((a, b) => b.tier - a.tier);
      const ordered = [...data.pinned, ...rest];
      const gold = ordered.filter((badge) => badge.tier >= 160).length;
      const count = ordered.length;
      return {
        key: "achievements",
        title: "Achievements",
        empty: count === 0,
        shown: count <= MEDALS_SHOWN + 2 ? count : MEDALS_SHOWN,
        summary:
          count === 0
            ? "No achievements yet."
            : `${count}${data.total ? ` of ${data.total}` : ""} earned${gold > 0 ? ` · ${gold} gold` : ""}`,
        medals: ordered.map((badge) => ({
          code: badge.code,
          emoji: badge.emoji,
          name: badge.name,
          tier: TIER_LABEL(badge.tier),
          tone: toneOfTier(badge.tier),
          pinned: pinned.has(badge.code),
        })),
      };
    }
    case "streak":
      return {
        key: "streak",
        title: "Work-day streak",
        value: days(data.current),
        detail: `Best ${days(data.best)}`,
        progress: null,
        progressLabel: null,
      };
    case "xp": {
      const index = FLANGE_CLASSES.indexOf(data.flange_class);
      const floor = CLASS_FLOORS[index] ?? 0;
      const next = index >= 0 && index < FLANGE_CLASSES.length - 1 ? CLASS_FLOORS[index + 1]! : null;
      return {
        key: "xp",
        title: `Season ${seasonLabel(data.season)}`,
        value: `${number(data.season_xp)} XP`,
        detail: next === null ? `Flange class ${data.flange_class}, the top` : `Flange class ${data.flange_class}`,
        progress: next === null ? 1 : share(data.season_xp - floor, next - floor),
        progressLabel:
          next === null
            ? "Top flange class"
            : `${number(Math.max(0, next - data.season_xp))} XP to class ${FLANGE_CLASSES[index + 1]}`,
      };
    }
    case "level": {
      const into = data.xp - data.level_at;
      const span = data.next_at === null ? null : data.next_at - data.level_at;
      return {
        key: "level",
        title: "Level",
        value: String(data.level),
        detail: span === null ? `${number(data.xp)} XP, top level` : `${number(into)} / ${number(span)} XP`,
        progress: span === null ? 1 : share(into, span),
        progressLabel:
          span === null ? "Top level" : `${number(Math.max(0, span - into))} XP to level ${data.level + 1}`,
      };
    }
    case "cards_owned":
      return {
        key: "cards_owned",
        title: "Cards owned",
        value: number(data.unique),
        detail: `of ${number(data.total)} · ${number(data.slots)} pockets`,
        progress: share(data.unique, data.total),
        progressLabel: `${number(data.unique)} of ${number(data.total)} cards`,
      };
    case "collection": {
      const rings = data.parts
        .filter((part) => part.total > 0)
        .map((part) => ({
          id: part.id,
          label: COLLECTION_PART_LABEL[part.id],
          owned: part.owned,
          total: part.total,
          share: share(part.owned, part.total),
        }));
      const overall = rings.length === 0 ? 0 : rings.reduce((sum, ring) => sum + ring.share, 0) / rings.length;
      return {
        key: "collection",
        title: "Collection",
        rings,
        summary: `${Math.round(overall * 100)}% complete`,
        facts: [
          { label: "Trophies", value: number(data.trophies) },
          ...(data.pet ? [{ label: "Lobby pet", value: data.pet }] : []),
        ],
      };
    }
    case "cards": {
      const empty = data.cards.length === 0;
      if (empty && !showEmpty) return null;
      const counted = data.owned !== undefined && data.total !== undefined && data.total > 0;
      return {
        key: "cards",
        title: "Card showcase",
        empty,
        summary: counted
          ? `${number(data.owned!)} of ${number(data.total!)} cards`
          : empty
            ? "No cards yet"
            : `${data.cards.length} ${data.cards.length === 1 ? "card" : "cards"}`,
        cards: data.cards.map((card) => ({
          ...card,
          rarityLabel: rarityWord(card.rarity),
          label: `${card.name}, ${card.rarity}${card.finish === "standard" ? "" : `, ${card.finish}`}`,
        })),
      };
    }
    case "trophies":
      return data.trophies.length === 0
        ? null
        : {
            key: "trophies",
            title: "Trophy shelf",
            trophies: data.trophies.map((trophy) => ({
              label: trophy.kind === "division" ? `Division ${placeWord(trophy.place)}` : placeWord(trophy.place),
              detail: `Season ${seasonLabel(trophy.season)}${trophy.division ? ` · ${trophy.division}` : ""}`,
              tone: toneOfPlace(trophy.place),
            })),
          };
    case "recent":
      return data.items.length === 0
        ? null
        : {
            key: "recent",
            title: "Recent unlocks",
            items: data.items.map((item) => ({
              code: item.code,
              emoji: item.emoji,
              name: item.name,
              tier: TIER_LABEL(item.tier),
              tone: toneOfTier(item.tier),
              date: shortDate(item.awarded_at),
            })),
          };
    case "seasons":
      return data.rows.length === 0
        ? null
        : {
            key: "seasons",
            title: "Season history",
            rows: data.rows.map((row) => ({
              season: row.season,
              label: seasonLabel(row.season),
              xp: `${number(row.xp)} XP`,
              rank: row.season === data.current ? "Running" : row.rank === null ? "Unranked" : `#${row.rank}`,
              current: row.season === data.current,
            })),
          };
    case "about":
      return input.bio.trim() === "" ? null : { key: "about", title: "About", text: input.bio };
    case "heatmap": {
      const total = data.days.filter((day) => day.date <= data.today).reduce((sum, day) => sum + day.count, 0);
      return {
        key: "heatmap",
        title: "Finished work",
        caption: `${items(total)} in the last 26 weeks`,
        label: `Activity over the last 26 weeks, ${items(total)}`,
        cells: data.days.map((day) => {
          const future = day.date > data.today;
          return {
            date: day.date,
            level: future ? -1 : heatLevel(day.count),
            count: future ? 0 : day.count,
            weekend: isWeekend(day.date),
            title: `${heatDay(day.date)}: ${future ? "still to come" : `${items(day.count)} finished`}`,
          };
        }),
      };
    }
    case "links":
      return input.links.length === 0
        ? null
        : { key: "links", title: "Links", links: input.links.map((link) => cardLink(link, input.linkIcons ?? {})) };
    default:
      return null;
  }
}

/** The header's level chip and bar, from the level block when this audience gets it. */
function headerLevel(blocks: CardInput["blocks"]): CardModel["level"] {
  const own = blocks.find((block): block is Of<"level"> => block.key === "level");
  if (own) {
    const span = own.next_at === null ? null : own.next_at - own.level_at;
    return {
      level: own.level,
      progress: span === null ? 1 : share(own.xp - own.level_at, span),
      caption:
        span === null
          ? `${number(own.xp)} XP`
          : `${number(Math.max(0, own.next_at! - own.xp))} XP to level ${own.level + 1}`,
    };
  }
  return null;
}

const roleLabel = (role: { persona: PersonaId; year: number }) => `${PERSONAS[role.persona].title} · ${role.year}`;

function headerRole(wrapped: ProfileWrapped | undefined): CardRole | null {
  const [newest, ...earlier] = wrapped?.roles ?? [];
  if (!newest) return null;
  return {
    persona: newest.persona,
    year: newest.year,
    label: roleLabel(newest),
    about: PERSONA_ABOUT[newest.persona],
    why: newest.why,
    earlier: earlier.map((role) => ({ persona: role.persona, year: role.year, label: roleLabel(role) })),
  };
}

/** A name once, whatever its case or spacing, so a department named like its division is not repeated. */
const key = (value: string) => value.trim().toLocaleLowerCase("id");

export function cardModel(input: CardInput): CardModel {
  const find = <K extends ProfileBlockData["key"]>(blockKey: K) =>
    input.blocks.find((block): block is Of<K> => block.key === blockKey);
  const placementData = find("department");
  const division = placementData?.division
    ? `${placementData.division.emoji ? `${placementData.division.emoji} ` : ""}${placementData.division.name}`
    : null;
  const seen = new Set(placementData?.division ? [key(placementData.division.name)] : []);
  const departments = (placementData?.departments ?? []).filter((name) => {
    const k = key(name);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const minimal = input.layout === "minimal";
  const theme = input.theme ?? DEFAULT_PROFILE_THEME;
  const accent = accentColours(input.accent, theme.hue);
  const wrapped = theme.role === "off" ? undefined : input.wrapped;
  const aboutCard = input.blocks.some((block) => block.key === "about") && input.bio.trim() !== "";
  const bodies = input.blocks.flatMap((block) => {
    const body = section(block, input);
    // A card with only its "nothing yet" line takes the least height it may.
    return body ? [{ body, w: block.w, h: "empty" in body && body.empty ? 1 : block.h }] : [];
  });
  const places = bentoPlacements(bodies.map(({ body, w, h }) => ({ key: body.key as BentoKey, w, h })));
  return {
    layout: input.layout,
    accent: { key: input.accent, ...accent },
    cover: minimal ? "none" : input.layout === "bold" ? "tall" : "short",
    banner: bannerPaint(theme.banner, accent.color, input.coverUrl ?? null),
    cardStyle: theme.card,
    avatar: {
      url: input.avatarUrl,
      initials: cardInitials(input.name),
      size: minimal ? "sm" : "lg",
      ring: !minimal,
    },
    name: input.name,
    displayName: input.displayName?.trim() || input.name,
    fullName: input.displayName?.trim() && key(input.displayName) !== key(input.name) ? input.name : null,
    role: headerRole(wrapped),
    rolePending: wrapped?.pending ?? null,
    level: headerLevel(input.blocks),
    email: find("email")?.address || null,
    placement: [...(division ? [division] : []), ...departments],
    headline: input.headline,
    // With the About card on, the bio lives there instead of the header.
    bio: aboutCard ? "" : input.bio,
    linkStyle: input.layout === "bold" ? "solid" : minimal ? "outline" : "soft",
    sections: bodies.map(({ body }) => ({ ...body, place: places.get(body.key as BentoKey)! })),
  };
}

/**
 * The words a renderer must show, in the order it must show them. Both renderers' tests check
 * their output against this, so a block moved or a label reworded in one of them fails the build.
 */
export function cardTextOrder(card: CardModel): string[] {
  return [
    card.displayName,
    ...(card.role ? [card.role.label] : []),
    ...(card.fullName ? [card.fullName] : []),
    ...(card.email ? [card.email] : []),
    ...card.placement,
    ...(card.headline ? [card.headline] : []),
    ...(card.level ? [`Level ${card.level.level}`, card.level.caption] : []),
    ...(card.bio ? [card.bio] : []),
    ...card.sections.flatMap((section) => {
      switch (section.key) {
        case "achievements":
          return [section.title, section.summary, ...section.medals.slice(0, section.shown).map((medal) => medal.name)];
        case "streak":
        case "xp":
        case "level":
        case "cards_owned":
          return [section.title, section.value, section.detail];
        case "collection":
          return [
            section.title,
            section.summary,
            ...section.rings.map((ring) => ring.label),
            ...section.facts.flatMap((fact) => [fact.label, fact.value]),
          ];
        case "cards":
          return [section.title, section.summary];
        case "trophies":
          return [section.title, ...section.trophies.flatMap((trophy) => [trophy.label, trophy.detail])];
        case "recent":
          return [section.title, ...section.items.map((item) => item.name)];
        case "seasons":
          return [section.title, ...section.rows.flatMap((row) => [row.label, row.xp, row.rank])];
        case "about":
          return [section.title, section.text];
        case "heatmap":
          return [section.title, section.caption];
        case "links":
          return [section.title, ...section.links.flatMap((link) => [link.primary, link.secondary])];
      }
    }),
  ];
}
