import { z } from "zod";

/**
 * Plaza themes: how one person sees the lobby. A theme is a viewer setting, never shared and never
 * stored on the server: it sets the office clock and weather the canvas draws with (sky.ts,
 * weather.ts), lays a colour grade over the room's still layer and, for a few, adds a light moving
 * layer (falling petals). People, name tags, seats and the things you can use are drawn on top of
 * the grade, so every theme keeps them as readable as `classic`.
 *
 * Each theme names a matching profile background (`cosmetics.ts` PROFILE_BACKGROUNDS), unlocked
 * the usual way; the theme itself is free.
 */

export const LOBBY_THEME_IDS = ["classic", "night", "rainy", "sakura", "arcade", "sunset", "cyber"] as const;
export const LobbyThemeId = z.enum(LOBBY_THEME_IDS);
export type LobbyThemeId = z.infer<typeof LobbyThemeId>;

export const DEFAULT_LOBBY_THEME: LobbyThemeId = "classic";

export type LobbyThemeInfo = {
  id: LobbyThemeId;
  name: string;
  /** One line for the picker. */
  blurb: string;
  /** Three colours for the picker's swatch, sky to floor. */
  swatch: readonly [string, string, string];
  /** The profile background that goes with it, or null. */
  background: string | null;
};

export const LOBBY_THEMES: Readonly<Record<LobbyThemeId, LobbyThemeInfo>> = {
  classic: {
    id: "classic",
    name: "Classic",
    blurb: "The office as it is: real time of day and real weather.",
    swatch: ["#8ec5ff", "#f3e7d3", "#b98b5e"],
    background: null,
  },
  night: {
    id: "night",
    name: "Night",
    blurb: "Late shift: moon in the windows, desk lamps on.",
    swatch: ["#141a3a", "#3a4378", "#f5c56b"],
    background: "night",
  },
  rainy: {
    id: "rainy",
    name: "Rainy day",
    blurb: "Gray afternoon, rain on the glass and in the garden.",
    swatch: ["#8d97a6", "#5b6b7d", "#cfd8e3"],
    background: "rain",
  },
  sakura: {
    id: "sakura",
    name: "Sakura",
    blurb: "Spring morning with cherry petals drifting down.",
    swatch: ["#ffd6e4", "#f7a1c0", "#fff4f8"],
    background: "sakura",
  },
  arcade: {
    id: "arcade",
    name: "Retro arcade",
    blurb: "Evening glow, purple tint and CRT scanlines.",
    swatch: ["#2a1450", "#ff4fb4", "#3ef0ff"],
    background: "arcade",
  },
  sunset: {
    id: "sunset",
    name: "Sunset",
    blurb: "Golden hour all day long.",
    swatch: ["#ffb35c", "#f06a7c", "#7b3f8f"],
    background: "sunset",
  },
  cyber: {
    id: "cyber",
    name: "Cyber",
    blurb: "Midnight blue with a neon grid on the floor.",
    swatch: ["#0b1030", "#00e5ff", "#ff2bd6"],
    background: "cyber",
  },
};

/** A stored value made safe: anything unknown is `classic`. */
export const normalizeLobbyTheme = (stored: unknown): LobbyThemeId =>
  LobbyThemeId.safeParse(stored).data ?? DEFAULT_LOBBY_THEME;
