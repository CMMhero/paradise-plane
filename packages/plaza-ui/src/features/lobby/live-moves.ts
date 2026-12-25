import type { LobbyAvatar } from "@plaza/contracts";

/**
 * What a look part does by itself, and when: part to trigger to move. The words are what people read in the Look
 * editor and the Collection; how it looks is in the part's own art, which reads the moment from `cueOf(m)`
 * (live-cues.ts) and the jump from `leapOf(m)` (jump-moves.ts has its height and time).
 *
 * Every trigger is something the lobby already tells everybody (walking, a seat, an emote, a chat line, the weather,
 * the light switch) or the shared clock, so nobody sends anything for it and all screens agree.
 */

/** On for as long as something is so: it eases in and out. */
export const STATES = ["run", "talk", "wave", "music", "rain", "dark", "sun"] as const;
/** A short move with a start and an end, one at a time. */
export const MOMENTS = ["stop", "turn", "idle", "sit", "arrive"] as const;
export type StateTrigger = (typeof STATES)[number];
export type MomentTrigger = (typeof MOMENTS)[number];
export type Trigger = "jump" | StateTrigger | MomentTrigger;
export const TRIGGERS: readonly Trigger[] = ["jump", ...STATES, ...MOMENTS];

/** The word on the button that plays it. */
export const TRIGGER_WORDS: Record<Trigger, string> = {
  jump: "Jump",
  run: "Run",
  talk: "Talk",
  wave: "Wave",
  music: "Dance",
  rain: "Rain",
  dark: "Dark",
  sun: "Sun",
  stop: "Stop",
  turn: "Turn",
  idle: "Wait",
  sit: "Sit",
  arrive: "Arrive",
};
/** How long a moment lasts, ms. */
export const MOMENT_MS: Record<MomentTrigger, number> = { stop: 700, turn: 720, idle: 2_600, sit: 900, arrive: 1_200 };

type Moves = { readonly [K in Trigger]?: string };

/** One sentence a trigger, in the order they are read out. */
const TABLE: { readonly [part: string]: Moves } = {
  // Back.
  "extra:jetpack": { jump: "Lights up and hovers when you jump.", stop: "Coughs out a puff of smoke when you stop." },
  "extra:wings": { jump: "Beats three times and glides down when you jump." },
  "extra:dragon-wings": { jump: "Two heavy beats lift you when you jump." },
  "extra:mech-wings": { jump: "Snaps open and hovers when you jump." },
  "extra:butterfly": { jump: "Flutters you up when you jump." },
  "extra:cape": { jump: "Fills with air as you come down from a jump.", turn: "Swings round after a sharp turn." },
  "extra:skateboard": { jump: "Flips under your feet when you jump." },
  "extra:rotor-pack": { jump: "Spins up and carries you when you jump.", run: "The rotor turns faster when you run." },
  "extra:hang-glider": {
    jump: "Snaps open and glides you down when you jump.",
    run: "Its ribbon streams when you run.",
  },
  "extra:balloon-bundle": {
    jump: "The balloons pull you up when you jump.",
    run: "They trail behind you when you run.",
  },
  "extra:paper-wings": {
    jump: "One flap and a long glide when you jump.",
    idle: "Folds itself again when you stand still.",
  },
  "extra:steam-pack": {
    jump: "The wheel spins and steam lifts you when you jump.",
    stop: "Lets off steam when you stop.",
  },
  "extra:crane-hook": { jump: "The crane takes your weight when you jump.", stop: "The hook swings on when you stop." },
  "extra:drone-pack": { jump: "Two drones lift you when you jump.", wave: "They loop when you wave." },
  "extra:phoenix-wings": {
    jump: "Three fiery beats lift you when you jump.",
    arrive: "Flares up when you come in.",
    dark: "Glows in the dark.",
  },
  "extra:praba": {
    jump: "Opens with rays of light when you jump.",
    turn: "Light runs over the gold when you turn sharply.",
    wave: "The rays open when you wave.",
  },
  // In the hand and on the body.
  "extra:balloon": { jump: "Pulls you up when you jump." },
  "extra:umbrella": { rain: "Opens by itself in the rain.", jump: "Floats you down when you jump." },
  "extra:lantern": { dark: "Shines and draws moths in the dark." },
  "extra:scarf": { run: "Streams behind you when you run.", stop: "Swings round you when you stop." },
  "extra:tool-belt": { run: "The tools jingle when you run.", stop: "They knock together when you stop." },
  "extra:weld-gloves": { wave: "Sparks fly when you wave or clap.", idle: "Strike a test arc when you stand still." },
  "extra:tape-measure": { run: "The tape pulls out behind you when you run.", stop: "Snaps back when you stop." },
  "extra:sky-pendant": {
    sun: "Holds a small sun when you stand in the sun.",
    rain: "Holds a rain cloud when it rains.",
    dark: "Holds the moon in the dark.",
    wave: "A ring of stars opens round you when you wave.",
  },
  "extra:star-wand": { wave: "Draws a ring of stars when you wave.", dark: "Glows in the dark." },
  "extra:angklung": { wave: "Rattles out notes when you wave.", music: "Plays along when somebody dances." },
  // Shoes.
  "shoes:rocket-boots": { jump: "Two flames lift you when you jump.", stop: "Spits sparks when you stop." },
  "shoes:spring-shoes": { jump: "The springs throw you up when you jump.", run: "They bounce when you run." },
  "shoes:cloud-steps": {
    jump: "Leaves steps of cloud in the air when you jump.",
    run: "Leaves small clouds when you run.",
  },
  "shoes:thunder-boots": { jump: "Lightning strikes when you jump and land.", stop: "Sparks fly when you stop." },
  "shoes:hover-shoes": { jump: "Boosts you when you jump." },
  "shoes:moon-boots": { jump: "Jumps slowly, like on the moon." },
  "shoes:ballet": { jump: "A full turn in the air when you jump." },
  "shoes:roller-skates": { jump: "A full turn in the air when you jump.", run: "The wheels spin when you run." },
  "shoes:light-ups": { stop: "Sparks fly from the soles when you stop.", run: "The lamps chase when you run." },
  "shoes:glow-runners": { dark: "The soles glow brighter in the dark.", stop: "A ring of light when you stop." },
  // Head.
  "hat:magic-hat": {
    idle: "A rabbit peeks out when you stand still.",
    jump: "The rabbit hops too when you jump.",
    wave: "Stars pour out when you wave.",
  },
  "hair:flame": {
    run: "Streams back when you run.",
    jump: "Flares up when you jump.",
    arrive: "Flares up when you come in.",
    rain: "Hisses and smokes in the rain.",
  },
  "glasses:status-visor": {
    talk: "Shows dots when you talk.",
    run: "Shows arrows when you run.",
    music: "Shows notes when somebody dances.",
    idle: "Nods off when you stand still.",
  },
  "glasses:sun-smart": { sun: "Go dark in the sun.", turn: "Glint when you turn sharply." },
  "face_mask:dragon": { talk: "Smokes when you talk.", wave: "Breathes a little fire when you wave." },
  "hat:beacon-helmet": { run: "The beacon turns when you run.", dark: "The lamp lights the way in the dark." },
  "outfit:raincoat": { rain: "The hood goes up in the rain.", dark: "Its strips shine in the dark." },
  "pants:twirl-skirt": {
    turn: "Twirls open when you turn sharply.",
    jump: "Opens like a parachute when you jump.",
    music: "Sways when somebody dances.",
  },
  "pants:light-line": {
    run: "Light runs down the legs when you run.",
    music: "The lines change color when somebody dances.",
    dark: "Glow in the dark.",
  },
  "outfit:neon-jacket": {
    music: "The light beats and changes color when somebody dances.",
    stop: "Sends a bright pulse when you stop.",
    dark: "Glows in the dark.",
  },
  "hat:propeller": { run: "Spins up when you run.", jump: "Lifts you when you jump." },
  "hat:headlamp": { dark: "The lamp lights the way in the dark." },
  "hat:rain-cloud": { rain: "Pours when it rains.", stop: "Flashes when you stop." },
  "hat:astro-bubble": { jump: "Jumps slowly, like on the moon." },
  "glasses:equaliser": { music: "The bars jump when somebody dances.", talk: "They follow your voice." },
  "glasses:led-visor": { talk: "Shows your voice when you talk.", run: "Shows arrows when you run." },
  "face_mask:equaliser": { talk: "Shows your voice when you talk.", music: "The bars jump when somebody dances." },
  "hair:aurora-waves": { dark: "Glows in the dark.", music: "The colors move when somebody dances." },
  "outfit:spacesuit": { jump: "Jumps slowly, like on the moon." },
};

const EMPTY: Moves = {};
export const movesOf = (field: string, value: string): Moves => TABLE[`${field}:${value}`] ?? EMPTY;
/** The triggers of one part, in reading order. */
export const triggersOf = (field: string, value: string): Trigger[] => Object.keys(movesOf(field, value)) as Trigger[];
/** Whether a part does something by itself: what "Animated" means on a tile. */
export const isAnimated = (field: string, value: string): boolean => TABLE[`${field}:${value}`] !== undefined;
/** "Spins up when you run. Lifts you when you jump." */
export const moveWords = (field: string, value: string): string => Object.values(movesOf(field, value)).join(" ");
export const ANIMATED: readonly string[] = Object.keys(TABLE);

/** The look fields a move can sit in, for what somebody has on. */
export const MOVE_FIELDS = [
  "extra",
  "shoes",
  "hat",
  "hair",
  "glasses",
  "face_mask",
  "outfit",
  "pants",
] as const satisfies readonly (keyof LobbyAvatar)[];

const worn = new WeakMap<LobbyAvatar, ReadonlySet<Trigger> | null>();
/** Every trigger somebody's look answers to, or null for none. Kept per look, so a frame makes nothing. */
export function triggersWorn(look: LobbyAvatar): ReadonlySet<Trigger> | null {
  let found = worn.get(look);
  if (found === undefined) {
    const all = new Set(MOVE_FIELDS.flatMap((field) => triggersOf(field, String(look[field]))));
    found = all.size > 0 ? all : null;
    worn.set(look, found);
  }
  return found;
}

/** Whether they wear one of the same animated parts: side by side, the two move together. */
export const sameAnimated = (a: LobbyAvatar, b: LobbyAvatar): boolean =>
  MOVE_FIELDS.some((field) => a[field] === b[field] && isAnimated(field, String(a[field])));
