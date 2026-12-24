import { isAway, seatOf, type LobbyRoomDef } from "@plaza/contracts";
import type { Ground } from "./companion-walk";
import { emoteInfo, gestureOf } from "./emotes";
import { figureSeed } from "./figure-draw";
import { paintCompanion, stepCompanion, type Companion, type Mood, type State } from "./figure-pets";
import type { DrawPerson, Scene } from "./lobby-draw";
import { emoteAt } from "./lobby-state";
import { jumpAge } from "./jump";
import { figureInView, type ViewBox } from "./cull";

/**
 * Everyone's companion in the room, each frame: who has one, where its owner is and what they are up
 * to, who is near enough to catch its eye. The pets are stepped together and drawn in among the people
 * by where they stand, not with their owner. Nothing here is sent: every browser works it out from the
 * people it already sees.
 */

type Pet = {
  c: Companion;
  st: State | null;
  eye: { x: number; y: number };
  y: number;
  seen: boolean;
  faint: boolean;
  frame: number;
};

/** Kept from frame to frame: one per person with a pet. */
const pool = new Map<string, Pet>();
let frames = 0;
const shown: Pet[] = [];
const ground: { room: LobbyRoomDef | null; g: Ground } = {
  room: null,
  g: { walk: { minX: 0, maxX: 0, minY: 0, maxY: 0 }, seats: [], others: new Float32Array(256), count: 0 },
};
/** Under this many screen pixels to a room unit a pet is a smudge: its small parts are left out. */
const SMALL_PX = 1.15;
/** With more than this many in sight at once they are drawn simply sooner. */
const CROWD = 14;
const HEED = 120;

const blank = (): Pet => ({
  c: {
    pet: "cat",
    side: 1,
    t: 0,
    now: 0,
    seed: 0,
    stride: 0,
    seated: false,
    at: { x: 0, y: 0 },
    reducedMotion: false,
  },
  st: null,
  eye: { x: 0, y: 0 },
  y: 0,
  seen: false,
  faint: false,
  frame: 0,
});
function moodOf(drawn: DrawPerson, now: number, c: Companion): void {
  const shownNow = emoteAt(drawn.entry, now);
  c.moodMs = shownNow?.age ?? 0;
  c.mood = shownNow ? moodFor(shownNow) : null;
}

/** What a pet makes of an emote of its owner's, or of what someone did to them. */
export function moodFor(emote: NonNullable<ReturnType<typeof emoteAt>>): Mood | null {
  if (gestureOf(emote) === "pat") return "pat";
  if (!emote.emote) return "hello";
  if (emote.emote === "cry" || emote.emote === "angry") return "sad";
  if (emote.emote === "sleepy") return "sleepy";
  const { motion, group } = emoteInfo(emote.emote);
  if (motion === "bounce" || motion === "spin") return "joy";
  return motion === "still" && group !== "reactions" ? null : "hello";
}

/** Steps every companion in the room to now and lines the ones in sight up back to front. */
export function stepCompanions(
  scene: Pick<Scene, "room" | "people" | "now" | "reducedMotion" | "font" | "camera" | "dpr" | "pets">,
  view: ViewBox,
): readonly Pet[] {
  const { room, people, now, reducedMotion } = scene;
  const { g } = ground;
  if (ground.room !== room) {
    ground.room = room;
    g.walk = room.walk;
    g.blocks = room.blocks;
    g.seats = room.seats;
  }
  if (g.others.length < people.length * 2) g.others = new Float32Array(people.length * 4);
  g.count = 0;
  for (const person of people) {
    g.others[g.count++] = person.pos.x;
    g.others[g.count++] = person.pos.y;
  }
  shown.length = 0;
  const px = scene.camera.scale * scene.dpr;
  frames++;
  let used = 0;
  let inSight = 0;
  for (const person of people)
    if (person.entry.person.avatar.pet !== "none" && figureInView(view, person.pos)) inSight++;
  const detail = px < (inSight > CROWD ? SMALL_PX * 1.8 : SMALL_PX) ? 1 : 2;
  for (const drawn of people) {
    const { person } = drawn.entry;
    const { avatar } = person;
    if (avatar.pet === "none") continue;
    let slot = pool.get(person.sub);
    if (!slot) pool.set(person.sub, (slot = blank()));
    slot.frame = frames;
    used++;
    const { c } = slot;
    const seat = seatOf(room, person.seat);
    c.pet = avatar.pet;
    c.coat = avatar.pet_coat;
    c.tint = avatar.pet_tint;
    c.extra = avatar.pet_extra;
    c.size = avatar.pet_size;
    c.name = avatar.pet_name;
    c.font = scene.font;
    c.now = now;
    c.t = reducedMotion ? 0 : now;
    c.seed = figureSeed(person.sub);
    c.reducedMotion = reducedMotion;
    c.stride = drawn.walking ? 1 : 0;
    c.at!.x = drawn.pos.x;
    c.at!.y = drawn.pos.y;
    c.ground = g;
    // On a back, it runs along behind the carrier's own.
    c.place = drawn.ride ? 1.7 : 1;
    c.seated = seat !== null || drawn.ride !== undefined;
    c.asleep = isAway(person) || seat?.kind === "bed" || seat?.kind === "hammock";
    // Up and down the room it keeps the way it was pointing.
    if (drawn.facing === "left") c.side = -1;
    else if (drawn.facing === "right" || slot.st === null) c.side = 1;
    c.hopMs = jumpAge(person.sub, now);
    moodOf(drawn, now, c);
    c.heed = heedOf(drawn, people, scene.pets?.items, slot.eye);
    slot.seen = figureInView(view, drawn.pos);
    c.detail = slot.seen ? detail : 0;
    slot.faint = isAway(person);
    slot.st = stepCompanion(c);
    slot.y = slot.st.walk.y;
    if (slot.seen) shown.push(slot);
  }
  if (pool.size > used) for (const [sub, slot] of pool) if (slot.frame !== frames) pool.delete(sub);
  return shown.sort(byY);
}

const byY = (a: Pet, b: Pet): number => a.y - b.y;

/** The nearest other person or resident pet to `drawn`, close enough to look at. */
function heedOf(
  drawn: DrawPerson,
  people: readonly DrawPerson[],
  residents: readonly { x: number; y: number }[] | undefined,
  out: { x: number; y: number },
): { x: number; y: number } | null {
  let best = HEED * HEED;
  let found = false;
  const { x, y } = drawn.pos;
  for (const other of people) {
    if (other === drawn) continue;
    const d = (other.pos.x - x) ** 2 + (other.pos.y - y) ** 2;
    if (d >= best) continue;
    best = d;
    found = true;
    out.x = other.pos.x;
    out.y = other.pos.y;
  }
  if (residents)
    for (const pet of residents) {
      const d = (pet.x - x) ** 2 + (pet.y - y) ** 2;
      if (d >= best) continue;
      best = d;
      found = true;
      out.x = pet.x;
      out.y = pet.y;
    }
  return found ? out : null;
}

/** Draws the companions from index `from` that stand no nearer to us than `maxY`; the next index. */
export function drawCompanionsUntil(
  ctx: CanvasRenderingContext2D,
  pets: readonly Pet[],
  from: number,
  maxY: number,
): number {
  let i = from;
  for (; i < pets.length && pets[i]!.y <= maxY; i++) {
    const { c, st, faint } = pets[i]!;
    const alpha = ctx.globalAlpha;
    if (faint) ctx.globalAlpha = alpha * 0.55;
    paintCompanion(ctx, c, st!, st!.walk.x, st!.walk.y);
    ctx.globalAlpha = alpha;
  }
  return i;
}
