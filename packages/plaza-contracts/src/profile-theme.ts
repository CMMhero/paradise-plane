import { z } from "zod";
import { terangRona } from "./appearance.ts";

/**
 * How a profile page is painted on top of the owner's Space look: the banner across the top, a
 * custom accent hue, and the card surface. Every colour comes from a fixed table or a number, never
 * from user text, so the CSS the renderers write can't carry anything but colours.
 *
 * The banner is the one source for both places a person's cover shows: the profile pages (inside
 * Space and public) and Space's own profile cover, which reads it from the Contract 3 card. The
 * photo option is Space's cover photo: images are still uploaded and picked in Space; Plaza only
 * decides whether the photo or a colour shows.
 */

/** Preset gradients, top-left to bottom-right. */
export const BANNER_GRADIENTS = {
  senja: { label: "Dusk", stops: ["#f97316", "#db2777", "#6d28d9"] },
  fajar: { label: "Dawn", stops: ["#fde68a", "#f472b6"] },
  laut: { label: "Sea", stops: ["#0ea5e9", "#1e3a8a"] },
  hutan: { label: "Forest", stops: ["#22c55e", "#064e3b"] },
  bara: { label: "Ember", stops: ["#facc15", "#dc2626"] },
  permen: { label: "Candy", stops: ["#a78bfa", "#f0abfc"] },
  baja: { label: "Steel", stops: ["#94a3b8", "#334155"] },
  malam: { label: "Night", stops: ["#312e81", "#0f172a"] },
} as const;
export const BannerGradient = z.enum(Object.keys(BANNER_GRADIENTS) as [keyof typeof BANNER_GRADIENTS]);
export type BannerGradient = z.infer<typeof BannerGradient>;

/**
 * - `auto` (the default): the Space cover photo when the person has one, else the accent gradient.
 * - `accent`: the accent fading to near black, the look every page had before this setting.
 * - `solid`: the accent, flat.
 * - `gradient`: one of `BANNER_GRADIENTS`.
 * - `space_cover`: the Space cover photo; the accent gradient while there is none.
 */
export const ProfileBanner = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("auto") }),
  z.object({ kind: z.literal("accent") }),
  z.object({ kind: z.literal("solid") }),
  z.object({ kind: z.literal("gradient"), preset: BannerGradient }),
  z.object({ kind: z.literal("space_cover") }),
]);
export type ProfileBanner = z.infer<typeof ProfileBanner>;

export const PROFILE_BANNER_LABEL: Record<ProfileBanner["kind"], string> = {
  auto: "Automatic",
  accent: "Accent fade",
  solid: "Solid accent",
  gradient: "Gradient",
  space_cover: "Space cover photo",
};

/** The card surface: Space's layer colour, an outline on the page background, or a tint of the accent. */
export const ProfileCardStyle = z.enum(["filled", "outlined", "tinted"]);
export type ProfileCardStyle = z.infer<typeof ProfileCardStyle>;

export const PROFILE_CARD_STYLE_LABEL: Record<ProfileCardStyle, string> = {
  filled: "Filled",
  outlined: "Outlined",
  tinted: "Tinted",
};

/** Accent hue 0..359 for the `kustom` accent, the same scale as Space's own custom scheme. */
export const AccentHue = z.int().min(0).max(359);

/**
 * Who sees the Wrapped role in the profile header: colleagues (the default, stored as nothing), everybody with the
 * public link too, or nobody.
 */
export const ProfileRoleShare = z.enum(["colleagues", "public", "off"]);
export type ProfileRoleShare = z.infer<typeof ProfileRoleShare>;

export const ProfileTheme = z.object({
  banner: ProfileBanner,
  /** Used when the accent is `kustom`; kept when the owner switches back, so it isn't lost. */
  hue: AccentHue.nullable(),
  card: ProfileCardStyle,
  /** Missing is `colleagues`. A save without it (an older editor) keeps what is stored. */
  role: ProfileRoleShare.optional(),
});
export type ProfileTheme = z.infer<typeof ProfileTheme>;

export const DEFAULT_PROFILE_THEME: ProfileTheme = { banner: { kind: "auto" }, hue: null, card: "filled" };

/** A stored theme made whole: each part that doesn't parse falls back to its default on its own. */
export function normalizeTheme(stored: unknown): ProfileTheme {
  const raw = (typeof stored === "object" && stored !== null ? stored : {}) as Record<string, unknown>;
  const role = ProfileRoleShare.safeParse(raw.role).data;
  return {
    banner: ProfileBanner.safeParse(raw.banner).data ?? DEFAULT_PROFILE_THEME.banner,
    hue: AccentHue.safeParse(raw.hue).data ?? null,
    card: ProfileCardStyle.safeParse(raw.card).data ?? DEFAULT_PROFILE_THEME.card,
    ...(role === undefined ? {} : { role }),
  };
}

/** The `kustom` accent for a hue: the lightness Space picks for that hue band, so white text stays readable. */
export function hueColours(hue: number): { color: string; soft: string } {
  const h = ((Math.round(hue) % 360) + 360) % 360;
  return { color: `oklch(${terangRona(h)} 0.17 ${h})`, soft: `oklch(0.95 0.03 ${h})` };
}

/** Near black the accent fades into, the same on light and dark pages. */
const FADE_TO = "#1d1a1a";

export type BannerPaint = {
  /** A CSS `background` value made of colours and numbers only. */
  background: string;
  /** The Space cover photo to lay over `background`, when the banner shows it and there is one. */
  image: string | null;
};

/** Whether the banner shows Space's cover photo (when the person has one). */
export const showsSpaceCover = (banner: ProfileBanner) => banner.kind === "auto" || banner.kind === "space_cover";

/** What the banner draws, from the theme, the accent colour and the person's Space cover photo (already checked safe). */
export function bannerPaint(banner: ProfileBanner, accent: string, coverUrl: string | null): BannerPaint {
  const fade = `linear-gradient(135deg, ${accent}, ${FADE_TO})`;
  switch (banner.kind) {
    case "accent":
      return { background: fade, image: null };
    case "solid":
      return { background: accent, image: null };
    case "gradient":
      return {
        background: `linear-gradient(135deg, ${BANNER_GRADIENTS[banner.preset].stops.join(", ")})`,
        image: null,
      };
    case "auto":
    case "space_cover":
      return { background: fade, image: coverUrl };
  }
}
