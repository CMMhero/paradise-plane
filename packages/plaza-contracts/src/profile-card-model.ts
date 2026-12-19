import {
  PROFILE_ACCENTS,
  type ProfileAccent,
  type ProfileBlockData,
  type ProfileLayout,
  type ProfileLink,
} from "./profiles.ts";
import { TIER_LABEL } from "./public.ts";

/**
 * The profile card, decided once. The public page (server-rendered HTML) and the card inside
 * Space (React) both draw from this, so they can't drift: what is in the header and in what order,
 * which blocks become sections and what each says, how big the photo and cover are. A renderer
 * only turns the model into markup. `profile-card-model.test.ts` fixes the output.
 *
 * Header order: photo, name, email, division and department chips (each once), headline, handle,
 * bio, links. Email, division and department are header lines, not sections.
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

export type CardSection =
  | {
      key: "badges";
      title: string;
      badges: { code: string; emoji: string; name: string; tier: string }[];
      empty: boolean;
    }
  | { key: "streak" | "xp"; title: string; stats: { label: string; value: string }[] }
  | {
      key: "heatmap";
      title: string;
      caption: string;
      label: string;
      /** 0 for none up to 4, or -1 for a day after today (drawn blank). Monday first, columns of 7. */
      cells: { date: string; level: number }[];
    };

export type CardModel = {
  layout: ProfileLayout;
  accent: { key: ProfileAccent; color: string };
  /** `none` for the minimal layout, `tall` for bold. */
  cover: "none" | "short" | "tall";
  avatar: { url: string | null; initials: string; size: "lg" | "sm"; ring: boolean };
  name: string;
  email: string | null;
  /** Division first, then departments; each named once. */
  placement: string[];
  headline: string;
  handle: string | null;
  bio: string;
  links: ProfileLink[];
  linkStyle: "soft" | "outline" | "solid";
  sections: CardSection[];
};

export type CardInput = {
  name: string;
  handle: string | null;
  headline: string;
  bio: string;
  links: readonly ProfileLink[];
  accent: ProfileAccent;
  layout: ProfileLayout;
  /** Shown when set; null falls back to initials. The caller decides who may see a photo. */
  avatarUrl: string | null;
  /** The blocks this audience gets, in the owner's order. Header blocks are read from here. */
  blocks: readonly ProfileBlockData[];
  /** Colleagues see a "No badges yet" card; a public page drops an empty one. */
  showEmpty: boolean;
};

const level = (count: number) => (count === 0 ? 0 : count === 1 ? 1 : count <= 2 ? 2 : count <= 4 ? 3 : 4);

function section(data: ProfileBlockData, showEmpty: boolean): CardSection | null {
  switch (data.key) {
    case "badges": {
      if (data.held.length === 0 && !showEmpty) return null;
      const pinned = new Set(data.pinned.map((badge) => badge.code));
      const ordered = [...data.pinned, ...data.held.filter((badge) => !pinned.has(badge.code))];
      return {
        key: "badges",
        title: "Badges",
        empty: ordered.length === 0,
        badges: ordered.map((badge) => ({
          code: badge.code,
          emoji: badge.emoji,
          name: badge.name,
          tier: TIER_LABEL(badge.tier),
        })),
      };
    }
    case "streak":
      return {
        key: "streak",
        title: "Work-day streak",
        stats: [
          { label: "Current", value: days(data.current) },
          { label: "Best", value: days(data.best) },
        ],
      };
    case "xp":
      return {
        key: "xp",
        title: `Season ${seasonLabel(data.season)}`,
        stats: [
          { label: "Flange class", value: String(data.flange_class) },
          { label: "Season XP", value: data.season_xp.toLocaleString("en-US") },
        ],
      };
    case "heatmap": {
      const total = data.days.filter((day) => day.date <= data.today).reduce((sum, day) => sum + day.count, 0);
      return {
        key: "heatmap",
        title: "Finished work",
        caption: `${items(total)} in the last 26 weeks`,
        label: `Activity over the last 26 weeks, ${items(total)}`,
        cells: data.days.map((day) => ({ date: day.date, level: day.date > data.today ? -1 : level(day.count) })),
      };
    }
    default:
      return null;
  }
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
  return {
    layout: input.layout,
    accent: { key: input.accent, color: PROFILE_ACCENTS[input.accent].color },
    cover: minimal ? "none" : input.layout === "bold" ? "tall" : "short",
    avatar: {
      url: input.avatarUrl,
      initials: cardInitials(input.name),
      size: minimal ? "sm" : "lg",
      ring: !minimal,
    },
    name: input.name,
    email: find("email")?.address || null,
    placement: [...(division ? [division] : []), ...departments],
    headline: input.headline,
    handle: input.handle,
    bio: input.bio,
    links: [...input.links],
    linkStyle: input.layout === "bold" ? "solid" : minimal ? "outline" : "soft",
    sections: input.blocks.flatMap((block) => section(block, input.showEmpty) ?? []),
  };
}

/**
 * The words a renderer must show, in the order it must show them. Both renderers' tests check
 * their output against this, so a block moved or a label reworded in one of them fails the build.
 */
export function cardTextOrder(card: CardModel): string[] {
  return [
    card.name,
    ...(card.email ? [card.email] : []),
    ...card.placement,
    ...(card.headline ? [card.headline] : []),
    ...(card.handle ? [`@${card.handle}`] : []),
    ...(card.bio ? [card.bio] : []),
    ...card.links.map((link) => link.label),
    ...card.sections.flatMap((section) => {
      switch (section.key) {
        case "badges":
          return [section.title, ...(section.empty ? ["No badges yet."] : section.badges.map((badge) => badge.name))];
        case "streak":
        case "xp":
          return [section.title, ...section.stats.flatMap((stat) => [stat.label, stat.value])];
        case "heatmap":
          return [section.title, section.caption];
      }
    }),
  ];
}
