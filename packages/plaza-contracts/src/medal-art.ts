import { LINE_EMBLEMS, type EmblemNode } from "./medal-emblems.ts";
import type { PersonaId } from "./wrapped.ts";

/**
 * The medals: one drawing for every achievement, crown, trophy and event badge, as plain SVG text, so
 * the web pages (plaza-ui `Medal`), the lobby canvas and the server's public profile page show the same.
 *
 * What a medal says, from the outside in:
 * - the metal and its shape are the tier: a round bronze coin, a silver hex nut, a gold bolted flange.
 *   Trophies and crowns sit on a gold sunburst with a crown on top; an event badge hangs on a ribbon.
 * - the enamel in the middle is the group (work, games, lobby...).
 * - the emblem is the achievement itself. `MEDALS` maps every code by hand, and a server test
 *   (`tests/medal-emblems.test.ts`) fails when the catalog gains a code without one.
 *
 * Flat cel style like the coin and the item art: a thickness under the face, one hard shade step on the
 * right, no gradients or ids (so any number of them fit on one page). 100 by 100 units.
 */

export type { EmblemNode };

// ---------------------------------------------------------------------------------------------
// Emblems of our own
// ---------------------------------------------------------------------------------------------

const p = (d: string, more: Record<string, string> = {}): EmblemNode => ["path", { d, ...more }];
const dot = (cx: number, cy: number, r: number, more: Record<string, string> = {}): EmblemNode => [
  "circle",
  { cx: String(cx), cy: String(cy), r: String(r), ...more },
];
const placed = (nodes: readonly EmblemNode[], transform: string, width: string): EmblemNode[] =>
  nodes.map(([tag, attributes]) => [tag, { ...attributes, transform, "stroke-width": width }]);
const INK = { fill: "currentColor", stroke: "none" };

/** Pipe-yard, holiday and office pictures an icon set does not have. */
const OWN_EMBLEMS = {
  "pipe-elbow": [
    p("M5 5h7.5A6.5 6.5 0 0 1 19 11.5V19"),
    p("M5 11h5.5a2.5 2.5 0 0 1 2.5 2.5V19"),
    p("M4 3v10M11 20h10"),
  ],
  flange: [
    dot(12, 12, 10),
    dot(12, 12, 3.6),
    ...[0, 1, 2, 3, 4, 5].map((i) =>
      dot(
        Math.round((12 + Math.cos((i * Math.PI) / 3) * 6.9) * 100) / 100,
        Math.round((12 + Math.sin((i * Math.PI) / 3) * 6.9) * 100) / 100,
        1.15,
        INK,
      ),
    ),
  ],
  /** Pipe ends stacked in a neat pyramid. */
  "pipe-stack": [
    [12, 6.4],
    [6.9, 15.4],
    [17.1, 15.4],
  ]
    .flatMap(([x, y]) => [dot(x!, y!, 4.6), dot(x!, y!, 1.5, INK)])
    .concat([p("M2 21.6h20")]),
  /** Three flanged pipes, sorted by length. */
  "pipe-lengths": [
    p("M3 5h7M3 2.6v4.8M10 2.6v4.8"),
    p("M3 12h12M3 9.6v4.8M15 9.6v4.8"),
    p("M3 19h18M3 16.6v4.8M21 16.6v4.8"),
  ],
  /** A hex nut nobody can name. */
  "part-question": [
    p("m12 1.8 8.8 5.1v10.2L12 22.2l-8.8-5.1V6.9z"),
    p("M9.4 9.4a2.7 2.7 0 1 1 3.9 2.5c-.9.5-1.3 1-1.3 1.9"),
    dot(12, 17, 1.2, INK),
  ],
  valve: [p("M7 3h10M12 3v10.5"), p("M3 9v9l18-9v9z")],
  "letter-tile": [
    ["rect", { x: "3", y: "3", width: "18", height: "18", rx: "3.5" }],
    p("M9 7.5v9M15.5 7.5 9 12.8M11.6 10.8l4.2 5.7"),
  ],
  owl: [
    p("M5 3.5C6 5 7.4 5.6 9 5.6h6c1.6 0 3-.6 4-2.1V13a7 7 0 0 1-14 0z"),
    dot(9, 10.5, 1.9),
    dot(15, 10.5, 1.9),
    p("m12 13-1.1 1.8h2.2z", { fill: "currentColor" }),
    p("M9.5 20v1.5M14.5 20v1.5"),
  ],
  "high-five": [
    ...placed(LINE_EMBLEMS.hand, "translate(-2.6 7.4) rotate(9 12 12) scale(.62)", "3.2"),
    ...placed(LINE_EMBLEMS.hand, "translate(26.6 7.4) rotate(-9 -12 12) scale(-.62 .62)", "3.2"),
    p("M12 2v3.4M7.4 3.4 9 6.2M16.6 3.4 15 6.2"),
  ],
  ketupat: [
    p("m12 4 7.5 7.5L12 19l-7.5-7.5z"),
    p("m8.2 7.8 7.5 7.5M15.8 7.8l-7.5 7.5"),
    p("M12 4V1.8M12 19l-3 3.4M12 19l3 3.4"),
  ],
  angpao: [
    ["rect", { x: "4.5", y: "2", width: "15", height: "20", rx: "2" }],
    p("M4.5 5.5C7 12.6 17 12.6 19.5 5.5"),
    dot(12, 11, 2.7, { fill: "currentColor" }),
    p("M9 17.6h6"),
  ],
  firework: [
    p("M12 6.4V2M12 13.6V18M8.4 10H4M15.6 10H20M9.5 7.5 6.4 4.4M14.5 7.5l3.1-3.1M9.5 12.5l-3.1 3.1M14.5 12.5l3.1 3.1"),
    p("M12 20.4V22"),
  ],
  "cat-nap": [
    p("M3 17c0-4 4-6.6 9-6.6s9 2.6 9 6.6c0 2.2-1.6 3.6-4 3.6H7c-2.4 0-4-1.4-4-3.6z"),
    p("M4.8 12.4V8.2l3.6 2.6"),
    p("M6.6 15.8h2.2M20.6 15.4c-1.4 1.9-4.8 2-7.6 1.6"),
    p("M14 2.6h4.4L14 7h4.4"),
  ],
  "cat-keys": [
    p("M6.5 2.5 9.2 5h5.6l2.7-2.5v5a5.5 5 0 0 1-11 0z"),
    p("M10 8h.01M14 8h.01"),
    ["rect", { x: "2.5", y: "14.5", width: "19", height: "7", rx: "2" }],
    p("M6.8 18h.01M10.3 18h.01M13.8 18h.01M17.3 18h.01"),
  ],
  gnome: [
    p("M12 1.5 19.5 11h-15z"),
    p("M6.5 11v4.2a5.5 6.6 0 0 0 11 0V11"),
    dot(12, 13.6, 1.4, INK),
    p("M8.8 17c1.4-1.3 2.4-1 3.2.2.8-1.2 1.8-1.5 3.2-.2"),
  ],
  "twist-cube": [
    p("m12 2 8.6 5v10L12 22l-8.6-5V7z"),
    p("m3.4 7 8.6 5 8.6-5M12 12v10"),
    p("m7.7 4.5 8.6 5M16.3 4.5l-8.6 5M7.7 9.5v10M16.3 9.5v10M3.4 12l8.6 5 8.6-5", { "stroke-width": "1.1" }),
  ],
  "duck-gold": [...placed(LINE_EMBLEMS.duck, "translate(1 5.6) scale(.86)", "2.3"), p("M5.5 1.5v5M3 4h5")],
  sock: [p("M9.5 2H18v9.6c0 1.9-.8 3.2-2.2 4.5L11.7 20a4.2 4.2 0 0 1-6-6l3.8-3.7z"), p("M9.5 6.2H18")],
} as const satisfies Record<string, readonly EmblemNode[]>;

export type EmblemId = keyof typeof LINE_EMBLEMS | keyof typeof OWN_EMBLEMS;
export const EMBLEMS: Readonly<Record<EmblemId, readonly EmblemNode[]>> = { ...LINE_EMBLEMS, ...OWN_EMBLEMS };

// ---------------------------------------------------------------------------------------------
// Which medal is which
// ---------------------------------------------------------------------------------------------

/** The enamel colours: the face and its shaded half. The keys are the achievement groups and three of the medal's own. */
const ENAMEL = {
  work: ["#2f6fe0", "#265cc0"],
  games: ["#8a4fe8", "#743fcb"],
  "sap-lab": ["#0f978e", "#0b7f77"],
  plaza: ["#dd5a2c", "#c14b20"],
  lobby: ["#2a9458", "#227c49"],
  radio: ["#d33d7c", "#b52f67"],
  avatar: ["#ae44c4", "#9536a9"],
  seasonal: ["#d1373b", "#b32b30"],
  /** Season trophies, crowns and rewards. */
  crown: ["#4b2f9e", "#3c2484"],
  /** The winning division's own: the trophy shelf's pink. */
  division: ["#b83a86", "#9d2e71"],
  event: ["#1c7fb4", "#166b99"],
  /** The lobby's hidden ones (secrets, feats and easter eggs), apart from the lobby's open achievements. */
  secret: ["#33508f", "#28407a"],
} as const;
export type MedalGroup = Exclude<keyof typeof ENAMEL, "secret">;

const group = (name: MedalGroup, emblems: Readonly<Record<string, EmblemId>>) =>
  Object.fromEntries(
    Object.entries<EmblemId>(emblems).map(([code, emblem]): [string, MedalMark] => [code, { group: name, emblem }]),
  );
export type MedalMark = { group: MedalGroup; emblem: EmblemId };

/** Every achievement and crown code of the catalog (apps/server `achievements/catalog.ts`), by hand. */
export const MEDALS: Readonly<Record<string, MedalMark>> = {
  ...group("work", {
    "tepat-waktu": "clock-check",
    "nyala-terus": "flame",
    "lintas-departemen": "handshake",
    beres: "check-check",
    "tepat-beruntun": "timer",
    "rajin-komentar": "message-square-text",
    "sigap-darurat": "siren",
    "angkat-berat": "weight",
    "penjelajah-proyek": "map",
    "kerja-bareng": "users",
    "hari-produktif": "trending-up",
    "pagi-buta": "sunrise",
    "penulis-wiki": "notebook-text",
    "tautan-cepat": "link",
    "catatan-tempel": "sticky-note",
  }),
  ...group("games", {
    "dua-tebakan": "lightbulb",
    "sambung-sempurna": "pipe-elbow",
    "grup-sempurna": "puzzle",
    "spek-jitu": "gauge",
    "sortir-bersih": "boxes",
    "lima-sehari": "tally-5",
    "main-terus": "gamepad-2",
    "langganan-kata-pipa": "letter-tile",
    "langganan-sambung-pipa": "valve",
    "langganan-group-up": "grid-2x2",
    "langganan-spec-match": "ruler",
    "langganan-fitting-fit": "flange",
    "langganan-rack-run": "forklift",
    "gudang-rapi": "warehouse",
    "langganan-whats-that-part": "part-question",
    "mata-jeli": "eye",
    "langganan-pipe-sort": "pipe-lengths",
    "pipa-rapi": "pipe-stack",
    "juara-harian": "medal",
    "tebakan-dewa": "wand-sparkles",
    "burung-hantu": "owl",
    "hari-sial": "cloud-rain",
  }),
  ...group("sap-lab", {
    "sap-harian": "flask-conical",
    "sap-beruntun": "calendar-days",
    "sap-ahli": "graduation-cap",
  }),
  ...group("plaza", {
    "mode-fokus": "focus",
    "jam-terbang": "hourglass",
    "maraton-fokus": "brain",
    "tampil-publik": "id-card",
    "anak-plaza": "calendar-check",
    "rajin-mencatat": "notebook-pen",
  }),
  ...group("lobby", {
    "langkah-pertama": "footprints",
    "penjelajah-ruang": "compass",
    ekspresif: "drama",
    "kamus-emote": "book-open-text",
    "ramah-tamah": "hand",
    "tos-dulu": "high-five",
    "tepuk-pundak": "hand-heart",
    "banyak-kenalan": "persons-holding-hands",
    "tukang-ngobrol": "messages-square",
    "betah-di-lobi": "sofa",
    "duduk-dulu": "armchair",
    "rajin-olahraga": "biceps-flexed",
    "penjaga-akuarium": "fish",
    "pemburu-rahasia": "search",
    "tidur-siang": "bed-double",
    "hantu-lobi": "ghost",
    "gym-lengkap": "dumbbell",
    "naik-turun": "elevator",
    "musim-ke-musim": "leaf",
    "hole-in-one": "land-plot",
    "di-bawah-par": "golf-ball",
    "langganan-mini-golf": "flag-triangle-right",
    "pemburu-telur": "egg",
    "kursi-keliling": "rocking-chair",
    "ketik-ketik": "message-circle-more",
    "burung-pagi": "bird",
    "penghuni-malam": "moon-star",
    "rutin-lobi": "repeat",
    "etalase-pertama": "gem",
    "etalase-penuh": "gallery-thumbnails",
    "foto-pertama": "camera",
    "foto-ramai": "images",
    "foto-rombongan": "film",
    "gaya-seribu": "person-arms-spread",
    "zoom-zoom": "telescope",
    "sahabat-rocky": "dog",
    "pecinta-kucing": "cat",
    "operator-tv": "satellite-dish",
    "tukang-putar-lagu": "music",
    "ruang-server": "plug",
    "ruang-arsip": "rat",
    "ruang-musholla": "hands-folded",
    "ruang-rapat": "presentation",
    // Secrets (contracts `LOBBY_SECRETS`).
    "rahasia-arcade-combo": "joystick",
    "rahasia-secret-shelf": "book",
    "rahasia-golden-cup": "coffee",
    "rahasia-rubber-duck": "duck",
    "rahasia-konami": "party-popper",
    "rahasia-piggy-full": "piggy-bank",
    "rahasia-purring-cat": "cat-nap",
    "rahasia-garden-gnome": "gnome",
    "rahasia-true-north": "wind",
    "rahasia-plant-whisperer": "plant-pot",
    "rahasia-pet-pals": "bone",
    "rahasia-hidden-message": "image",
    "rahasia-bullseye": "target",
    "rahasia-make-a-wish": "star",
    "rahasia-rubik-solved": "twist-cube",
    // Feats (`LOBBY_FEATS`).
    "lobi-feed-fish": "fish-symbol",
    "lobi-feed-birds": "birdhouse",
    "lobi-full-bloom": "flower-2",
    "lobi-long-flight": "send",
    "lobi-play-keys": "piano",
    "lobi-typing-test": "keyboard",
    "lobi-snake-charmer": "worm",
    "lobi-watch-party": "popcorn",
    "lobi-find-receptionist": "concierge-bell",
    "lobi-storm-proof": "cloud-lightning",
    "lobi-clockwork": "watch",
    "lobi-server-check": "monitor-check",
    "lobi-crank-archive": "scroll-text",
    "lobi-office-kit": "paperclip",
    // Easter eggs (`LOBBY_EGGS`).
    "telur-plant-ten": "sprout",
    "telur-tv-cheat": "gamepad-directional",
    "telur-hidden-crack": "brick-wall",
    "telur-golden-duck": "duck-gold",
    "telur-desk-note": "sticky-note",
    "telur-time-1717": "clock-5",
    "telur-cat-keyboard": "cat-keys",
    "telur-fountain-jump": "droplets",
    "telur-rack-order": "server",
    "telur-firefly-dusk": "bug",
    "telur-lost-sock": "sock",
    "telur-mailbox-knock": "mailbox",
    "telur-globe-spin": "globe",
    "telur-vending-kick": "cup-soda",
    "telur-musholla-calm": "mosque",
    "telur-plane-look": "plane",
  }),
  ...group("radio", {
    "pendengar-setia": "headphones",
    "penjelajah-gelombang": "radio",
    "keliling-24-7": "earth",
    "dj-dadakan": "disc-3",
  }),
  ...group("avatar", {
    "gaya-lengkap": "shirt",
    "kolektor-topi": "hat-glasses",
    "ganti-gaya": "wardrobe",
    "teman-berbulu": "paw-print",
    "acak-terus": "dices",
  }),
  ...group("seasonal", {
    "natal-di-plaza": "tree-pine",
    "tahun-baru": "firework",
    merdeka: "flag",
    "hari-raya": "ketupat",
    "gong-xi": "angpao",
    "tamu-musiman": "gift",
  }),
  ...group("crown", { trophy_season: "trophy", crown_week: "crown" }),
  ...group("division", { trophy_division_season: "trophy", crown_division_week: "crown" }),
};

/** Event badges are registered at run time with an emoji an admin chose; that stays stored, and the medal is this one. */
const EVENT_MARK: MedalMark = { group: "event", emblem: "ticket" };

/** The emblem and enamel of a badge code; an event badge or a code newer than this build gets the event medal. */
export const medalMark = (code: string): MedalMark => (Object.hasOwn(MEDALS, code) ? MEDALS[code]! : EVENT_MARK);

/** Plaza Wrapped's personas, in the gold medal. */
const PERSONA_EMBLEM: Readonly<Record<PersonaId, EmblemId>> = {
  "streak-keeper": "flame",
  gatekeeper: "shield-check",
  "heavy-lifter": "dumbbell",
  "night-owl": "owl",
  "early-bird": "sunrise",
  sprinter: "zap",
  "steady-hand": "target",
  closer: "check-check",
  "voice-of-the-team": "megaphone",
  collector: "playing-cards-fan",
  "badge-hunter": "medal",
  "puzzle-pro": "puzzle",
  explorer: "compass",
  "all-rounder": "rainbow",
  "rising-star": "sprout",
  "fresh-start": "sparkles",
};
/** The gold medal of a Wrapped persona. */
export const personaMark = (persona: PersonaId): MedalMark => ({
  group: "crown",
  emblem: PERSONA_EMBLEM[persona] ?? "sparkles",
});

// ---------------------------------------------------------------------------------------------
// The drawing
// ---------------------------------------------------------------------------------------------

export type MedalMetal = "bronze" | "silver" | "gold";
/** Face, shaded half, thickness, highlight. The gold is the coin's (plaza-ui `Coin`). */
const METAL: Record<MedalMetal, readonly [string, string, string, string]> = {
  bronze: ["#d98f55", "#c47a40", "#84451f", "#ffd9b3"],
  silver: ["#d5dce5", "#bcc6d2", "#717d8c", "#ffffff"],
  gold: ["#f5b92e", "#e5a31c", "#a8650a", "#ffe9a3"],
};
/** Not earned: plain steel. The shape and the emblem stay, so it is still the same medal. */
const STEEL = ["#a3acb8", "#929ca9", "#626c79", "#ccd3db"] as const;
const STEEL_ENAMEL = ["#67717e", "#5a6470"] as const;
const PAINT = "#fffaf0";

const at = (n: number) => String(Math.round(n * 100) / 100);
/** A closed wavy or spiked ring: `n` lobes between the two radii. */
function ringPath(cx: number, cy: number, n: number, outer: number, inner: number, soft: boolean): string {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const half = Math.PI / n;
    const x = (r: number, t: number) => at(cx + Math.cos(t) * r);
    const y = (r: number, t: number) => at(cy + Math.sin(t) * r);
    if (soft) {
      if (i === 0) d += `M${x(inner, a - half)} ${y(inner, a - half)}`;
      d += `Q${x(outer * 1.07, a - half * 0.5)} ${y(outer * 1.07, a - half * 0.5)} ${x(outer, a)} ${y(outer, a)}`;
      d += `Q${x(outer * 1.07, a + half * 0.5)} ${y(outer * 1.07, a + half * 0.5)} ${x(inner, a + half)} ${y(inner, a + half)}`;
    } else {
      d += `${i === 0 ? "M" : "L"}${x(outer, a)} ${y(outer, a)}L${x(inner, a + half)} ${y(inner, a + half)}`;
    }
  }
  return `${d}Z`;
}
/** A hexagon standing on a corner, its corners rounded. */
function hexPath(cx: number, cy: number, r: number): string {
  const corner = (i: number, k: number) => {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const b = ((i + Math.sign(k)) / 6) * Math.PI * 2 - Math.PI / 2;
    const t = Math.abs(k);
    return `${at(cx + r * (Math.cos(a) * (1 - t) + Math.cos(b) * t))} ${at(cy + r * (Math.sin(a) * (1 - t) + Math.sin(b) * t))}`;
  };
  let d = "";
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    d += `${i === 0 ? "M" : "L"}${corner(i, -0.17)}Q${at(cx + r * Math.cos(a))} ${at(cy + r * Math.sin(a))} ${corner(i, 0.17)}`;
  }
  return `${d}Z`;
}
const circlePath = (cx: number, cy: number, r: number) =>
  `M${at(cx - r)} ${at(cy)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

const HEX = hexPath(50, 48, 47);
const HEX_UNDER = hexPath(50, 52.5, 47);
const DISC = circlePath(50, 48, 43.5);
const DISC_UNDER = circlePath(50, 52.5, 43.5);
const FLANGE = ringPath(50, 48, 8, 47.4, 43.6, true);
const FLANGE_UNDER = ringPath(50, 52.5, 8, 47.4, 43.6, true);
const RAYS = ringPath(50, 52, 16, 47.5, 38, false);
const RAYS_UNDER = ringPath(50, 54, 16, 46, 38, false);
const ROSETTE = ringPath(50, 43, 14, 42, 38, true);
const ROSETTE_UNDER = ringPath(50, 45.5, 14, 42, 38, true);
const SPECIAL = circlePath(50, 53, 34);

const path = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
/** The right half of `d`: a nested svg cuts at its own edge, which needs no clip path and so no id. */
const half = (d: string, fill: string) =>
  `<svg x="50" y="0" width="50" height="100" viewBox="50 0 50 100">${path(d, fill)}</svg>`;

type Shape = "round" | "hex" | "flange" | "special" | "event";
const shapeOf = (mark: MedalMark, metal: MedalMetal): Shape =>
  mark.group === "crown" || mark.group === "division"
    ? "special"
    : mark.group === "event"
      ? "event"
      : metal === "gold"
        ? "flange"
        : metal === "silver"
          ? "hex"
          : "round";

export type MedalLook = {
  /** The badge code; its emblem and enamel come from `MEDALS`. */
  code?: string;
  /** An emblem and enamel named outright (a persona, a season reward), instead of a code. */
  mark?: MedalMark;
  metal?: MedalMetal;
  /** Not earned yet: the same medal in plain steel. */
  locked?: boolean;
  /** A secret nobody told them about: a lock on it, whatever the code. */
  secret?: boolean;
};

const memo = new Map<string, string>();

/** The medal's shapes, for inside an `<svg viewBox="0 0 100 100">`. Kept, so a page of them builds each once. */
export function medalMarkup(look: MedalLook): string {
  const { code = "", metal = "bronze", locked = false, secret = false } = look;
  const mark = look.mark ?? medalMark(code);
  const emblem: EmblemId = secret ? "lock" : mark.emblem;
  const shape = shapeOf(mark, metal);
  const paint = /^(rahasia|lobi|telur)-/.test(code) ? "secret" : mark.group;
  const key = `${shape}|${paint}|${emblem}|${metal}|${locked}`;
  const made = memo.get(key);
  if (made) return made;

  const [face, dark, under, light] = locked ? STEEL : METAL[metal];
  const [enamel, enamelDark] = locked ? STEEL_ENAMEL : ENAMEL[paint];
  let out = "";
  let cy = 48;
  let bowl = 32.5;
  switch (shape) {
    case "round":
      out += path(DISC_UNDER, under) + path(DISC, face) + half(DISC, dark);
      break;
    case "hex":
      out += path(HEX_UNDER, under) + path(HEX, face) + half(HEX, dark);
      bowl = 32;
      break;
    case "flange": {
      out += path(FLANGE_UNDER, under) + path(FLANGE, face) + half(FLANGE, dark);
      bowl = 30.5;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const x = 50 + Math.cos(a) * 39.6;
        const y = 48 + Math.sin(a) * 39.6;
        out += `<circle cx="${at(x)}" cy="${at(y + 0.9)}" r="3" fill="${under}"/><circle cx="${at(x)}" cy="${at(y)}" r="2.7" fill="${light}"/>`;
      }
      break;
    }
    case "special":
      cy = 53;
      bowl = 26.5;
      out +=
        path(RAYS_UNDER, under) +
        path(RAYS, metal === "gold" && !locked ? light : dark) +
        path(circlePath(50, 55, 35), under);
      out += path(SPECIAL, face) + half(SPECIAL, dark);
      // Its own crown, over the top edge.
      out += path("M35 21.5 32.5 5.5 42 12 50 2l8 10 9.5-6.5L65 21.5Z", under);
      out += path("M36.2 18.8 34.3 7.8 42.4 13.4 50 4l7.6 9.4 8.1-5.6-1.9 11Z", face);
      out += `<circle cx="50" cy="14.6" r="2.4" fill="${locked ? light : ENAMEL[mark.group][0]}"/>`;
      break;
    case "event":
      cy = 43;
      bowl = 28;
      out +=
        path("M28 60 18 97l14-5.5L41 100l8-33Z", enamelDark) + path("M72 60l10 37-14-5.5L59 100l-8-33Z", enamelDark);
      out += path("M33 62 24.5 93l8-3.2L39 96l7-28Z", enamel) + path("M67 62l8.5 31-8-3.2L61 96l-7-28Z", enamel);
      out += path(ROSETTE_UNDER, under) + path(ROSETTE, face) + half(ROSETTE, dark);
      break;
  }
  // The enamel sits in a sunk bowl: a lit lip below, a dark lip above.
  out += `<circle cx="50" cy="${at(cy + 1.3)}" r="${bowl + 1.7}" fill="${light}"/>`;
  out += `<circle cx="50" cy="${cy}" r="${bowl + 1.7}" fill="${under}"/>`;
  out += `<circle cx="50" cy="${at(cy + 0.8)}" r="${bowl}" fill="${enamel}"/>`;
  out += half(circlePath(50, cy + 0.8, bowl), enamelDark);
  // The emblem, with a hard shadow, in a square inside the bowl.
  const k = (bowl * 1.36) / 24;
  const shapes = emblemMarkup(emblem);
  const copy = (color: string, dy: number) =>
    `<g transform="translate(${at(50 - 12 * k)} ${at(cy + 0.8 - 12 * k + dy)}) scale(${at(k)})" color="${color}" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round">${shapes}</g>`;
  out += copy(locked ? "rgba(30,38,48,.5)" : "rgba(20,12,40,.42)", 2) + copy(locked ? "#e4e8ed" : PAINT, 0);
  memo.set(key, out);
  return out;
}

/** An emblem's own shapes, for inside an `<svg viewBox="0 0 24 24">` that sets the stroke. */
export const emblemMarkup = (emblem: EmblemId): string =>
  EMBLEMS[emblem].map(([tag, attributes]) => `<${tag}${attributesOf(attributes)}/>`).join("");

const attributesOf = (attributes: Readonly<Record<string, string>>) =>
  Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${value}"`)
    .join("");

/** The medal as a whole SVG document or inline element. Decorative: the name always stands beside it. */
export const medalSvg = (look: MedalLook, attributes = ""): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"${attributes} aria-hidden="true">${medalMarkup(look)}</svg>`;
