import { onStairs } from "./stairs";
import { vacuumSpot } from "./vacuum";
import { isAway, seatOf, type LobbyRoomDef } from "@plaza/contracts";
import type { Perch } from "./companion-ride";
import type { Ground } from "./companion-walk";
import { emoteInfo, gestureOf } from "./emotes";
import { figureSeed } from "./figure-draw";
import { depthOf, paintCompanion, stepCompanion, type Companion, type Mood, type State } from "./figure-pets";
import type { DrawPerson, Scene } from "./lobby-draw";
import { lampsNow, sunnyAt } from "./light-cast";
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
  room: LobbyRoomDef | null;
  hook: Perch;
};

/** Kept from frame to frame: one per person with a pet. */
const pool = new Map<string, Pet>();
let frames = 0;
const shown: Pet[] = [];
const ground: { room: LobbyRoomDef | null; since: number; moved: boolean; g: Ground } = {
  room: null,
  since: 0,
  /** Not the first room drawn: you came here from another. */
  moved: false,
  g: { walk: { minX: 0, maxX: 0, minY: 0, maxY: 0 }, seats: [], others: new Float32Array(256), count: 0 },
};
/** Under this many screen pixels to a room unit a pet is a smudge: its small parts are left out. */
const SMALL_PX = 1.15;
/** With more than this many in sight at once they are drawn simply sooner. */
const CROWD = 10;
const HEED = 120;
/** In a room this long, whoever turns up has come in by the door. */
const SETTLED_MS = 1_500;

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
  room: null,
  hook: { x: 0, y: 0, h: 0 },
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
    ground.moved = ground.room !== null;
    ground.room = room;
    ground.since = now;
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
  const detail = px < (inSight > CROWD ? SMALL_PX * 2.2 : SMALL_PX) ? 1 : 2;
  for (const drawn of people) {
    const { person } = drawn.entry;
    const { avatar } = person;
    if (avatar.pet === "none") continue;
    let slot = pool.get(person.sub);
    // New here, in a room we have been in a while: they came through the door. So did you, into a new one.
    let arrived = false;
    if (!slot) {
      pool.set(person.sub, (slot = blank()));
      // The first frames of a new room can be empty of people, so you may be new to it too.
      arrived = now - ground.since > SETTLED_MS || (ground.moved && drawn.isYou);
    } else arrived = slot.room !== room;
    slot.room = room;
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
    // Beside the chair of someone drawn up to a desk, not on the desk.
    c.at!.y = drawn.pos.y - (seat?.kind === "desk" ? 20 : 0);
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
    c.arrived = arrived;
    c.hook = avatar.pet === "bat" ? hookBy(drawn.pos, slot.hook) : null;
    c.warm = avatar.pet === "snowman" ? warmthAt(slot.st?.walk ?? drawn.pos) : 0;
    c.heed = heedOf(drawn, people, scene.pets?.items, slot.eye, room);
    slot.seen = figureInView(view, drawn.pos);
    c.detail = slot.seen ? detail : 0;
    slot.faint = isAway(person);
    slot.st = stepCompanion(c);
    slot.y = depthOf(c, slot.st);
    if (slot.seen) shown.push(slot);
  }
  if (pool.size > used) for (const [sub, slot] of pool) if (slot.frame !== frames) pool.delete(sub);
  return shown.sort(byY);
}

/** The nearest lampshade a bat can reach from (x, y): it hangs from the hem. */
function hookBy({ x, y }: { x: number; y: number }, out: Perch): Perch | null {
  let best = 92;
  let found = false;
  for (const lamp of lampsNow()) {
    if (lamp.ceiling) continue;
    const d = Math.hypot(lamp.x - x, lamp.y - y);
    if (d >= best) continue;
    best = d;
    found = true;
    // The glow sits in the shade; the floor it stands on is about this far below.
    out.x = lamp.x;
    out.y = lamp.y + HOOK_DROP;
    out.h = HOOK_DROP + FEET_BELOW - 7;
  }
  return found ? out : null;
}
/** From a lamp's glow down to where it is drawn in the room's depth, and from a middle to the floor under it. */
const HOOK_DROP = 30;
const FEET_BELOW = 16.6;

/** How warm it is at (x, y), 0..1: close to a lamp, or in the sun. */
function warmthAt({ x, y }: { x: number; y: number }): number {
  let warm = sunnyAt(x, y) * 0.8;
  for (const lamp of lampsNow())
    if (!lamp.ceiling) warm = Math.max(warm, 1 - Math.hypot(lamp.x - x, (lamp.y - y) * 1.2) / 95);
  return Math.min(1, Math.max(0, warm));
}

const byY = (a: Pet, b: Pet): number => a.y - b.y;

/** The nearest other person, resident pet or robot vacuum to `drawn`, close enough to look at. */
function heedOf(
  drawn: DrawPerson,
  people: readonly DrawPerson[],
  residents: readonly { x: number; y: number }[] | undefined,
  out: { x: number; y: number },
  room?: LobbyRoomDef,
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
  const robot = room ? vacuumSpot(room) : null;
  if (robot && (robot.x - x) ** 2 + (robot.y - y) ** 2 < best) {
    found = true;
    out.x = robot.x;
    out.y = robot.y;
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
    const { x, y } = st!.walk;
    if (ground.room) onStairs(ctx, ground.room, { x, y: y - 12 }, () => paintCompanion(ctx, c, st!, x, y));
    else paintCompanion(ctx, c, st!, x, y);
    ctx.globalAlpha = alpha;
  }
  return i;
}
