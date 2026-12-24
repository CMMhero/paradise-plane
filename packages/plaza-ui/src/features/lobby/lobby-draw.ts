import {
  AVATAR_RADIUS,
  BUBBLE_MS,
  isAway,
  doorSide,
  pomodoroAt,
  roomById,
  type LobbyFacing,
  type LobbyPerson,
  type LobbyRoomDef,
  type ObjectUse,
  type RoomDoor,
  type LobbyThemeId,
  type SeasonId,
} from "@plaza/contracts";
import { drawNameText, lobbyNameStyle, lobbyTitle } from "../../components/cosmetics/name-style-canvas";
import { emoteBody, emoteInfo, gestureOf } from "./emotes";
import { animateFigure, animInput, type HandTargets } from "./figure-anim";
import { drawStationPart, type Session } from "./stations";
import {
  drawContactShadow,
  drawFigure,
  emoteMood,
  figureSeed,
  HEAD_R,
  headY,
  leanFor,
  strideBob,
  strideOf,
} from "./figure-draw";
import { canvasFont } from "./lobby-font";
import { arrivalPhase, arrivalShift, drawArriving } from "./arrival-fx";
import { drawChatBubble, type BubbleScene } from "./bubble-styles";
import { emoteMaskDown, moodEase, talkOf } from "./figure-masks";
import { damp } from "./interp";
import { lerp } from "./procedural";
import { jumpAge, jumpPose, type JumpPose } from "./jump";
import { bubbleAt, emoteAt, EMOTE_MS, typingAt, type Camera, type Entry, type Point } from "./lobby-state";
import type { PhotoCache } from "./photo-cache";
import { drawCompanionsUntil, stepCompanions } from "./companion-layer";
import { drawPetFloor, drawPetOverlays, drawPetsUntil } from "./pets-draw";
import type { PetFrame } from "./pets-layer";
import { drawCrittersAbove, drawCrittersBelow } from "./critters";
import { drawInteractOutline, livingTarget, outlined } from "./interact-outline";
import type { InteractTarget } from "./interact-targets";
import { drawDrink, drinkInHand, poseDrink, seeDrink, tipHead } from "./drink-hand";
import { drawLying, drawObjects, drawStatus, restSpotOf, seatPose, tagLift } from "./world-draw";
import { drawSeatFront } from "./prop-seats";
import { drawTrainPlace } from "./train-offer";
import { drawTogetherFx, type PairPose } from "./together";
import { drawPlasters } from "./world-office-kit";
import { blindsAt, darkness, drawAirborne, drawDarkness, throwPlane } from "./world-fx";
import { castAt, sunlit } from "./light-cast";
import { beginLight, drawSunlit } from "./light-frame";
import { drawSayings } from "./world-play";
import { HELD_CARD_ID } from "./held-card-toy";
import { bindItemFx, drawHeldItem, drawItemFloor, itemFrame, itemRunOn, poseItem, poseItemHead } from "./world-items";
import { canvasSize } from "./room-art";
import { drawEggsBelow } from "./easter-eggs";
import { golfPose } from "./minigolf-game";
import { drawPutter } from "./minigolf-draw";
import { wardrobeMotion } from "./world-wardrobe";
import { sameScale, type RoomArt } from "./room-layer";

bindItemFx({ throwPlane });
import { guarded, trackDepth, unwindTo } from "./draw-guard";
import { boxInView, figureInView, labelInView, viewBox } from "./cull";
import { drawSeasonLight, drawSeasonLive } from "./season-decor";
import { drawThemeLive } from "./lobby-theme";
import type { CinemaChoices } from "./cinema";

export type DrawPerson = {
  entry: Entry;
  pos: Point;
  isYou: boolean;
  walking: boolean;
  facing: LobbyFacing;
  /** On someone's back: how far up and to the side of the carrier's feet they are drawn. */
  ride?: { dx: number; lift: number };
  /** On a machine, at a table, reaching for something (stations.ts): `pos` is already where they are drawn. */
  station?: Session;
  /** Who is on their back (drawn with them, in one motion): their own tag goes under their feet, clear of the rider's face. */
  carrying?: DrawPerson;
  /** Doing something with someone beside them (together.ts): how they move this frame. */
  pair?: PairPose;
};

/** How high a rider sits on a back, in room units: their head clears the carrier's. */
const RIDE_LIFT = 22;
const RIDE_SIDE = 9;

/** How far round the carrier's back each rider has come, so a turn swings them over instead of jumping. */
const rideSwing = new Map<string, { dx: number; lift: number }>();
const SWING_RATE = 18;

/**
 * Puts everyone riding someone (`/carry`) on that person's back: same spot and facing, a little up,
 * drawn behind the carrier, or in front when the carrier walks away from us. `drawCharacter` draws
 * them inside the carrier's own motion; here `ride.lift` already has their hop, for the name tag,
 * the bubbles and taps. In place.
 */
export function placeRiders(people: DrawPerson[], dtMs = Infinity, now = 0, reducedMotion = false): void {
  if (rideSwing.size > 0)
    for (const sub of rideSwing.keys())
      if (!people.some((one) => one.entry.person.sub === sub && one.entry.person.riding)) rideSwing.delete(sub);
  for (const rider of people) {
    const on = rider.entry.person.riding;
    const carrier = on ? people.find((one) => one.entry.person.sub === on) : undefined;
    if (!carrier || carrier === rider) continue;
    const { facing } = carrier;
    carrier.carrying = rider;
    rider.facing = facing;
    rider.walking = false;
    rider.pos = { x: carrier.pos.x, y: carrier.pos.y };
    const dx = facing === "right" ? -RIDE_SIDE : facing === "left" ? RIDE_SIDE : 0;
    const lift = facing === "left" || facing === "right" ? RIDE_LIFT - 5 : RIDE_LIFT;
    const { sub } = rider.entry.person;
    let swing = rideSwing.get(sub);
    if (!swing) rideSwing.set(sub, (swing = { dx, lift }));
    swing.dx = reducedMotion ? dx : damp(swing.dx, dx, SWING_RATE, dtMs);
    swing.lift = reducedMotion ? lift : damp(swing.lift, lift, SWING_RATE, dtMs);
    const age = jumpAge(carrier.entry.person.sub, now);
    const hop = age === null ? null : jumpPose(age, reducedMotion);
    rider.ride = { dx: swing.dx, lift: swing.lift + (hop?.lift ?? 0) };
  }
}

/** A door and how many people are in the room behind it (null until the directory arrives). */
export type DoorSign = { door: RoomDoor; count: number | null };

export type Scene = {
  room: LobbyRoomDef;
  /** The room's still layer (room-layer.ts), painted at the display scale and cached. */
  art: RoomArt;
  camera: Camera;
  /** Device pixels per CSS pixel. */
  dpr: number;
  /** A device that cannot keep up: the light leaves out its small touches (frame-pace.ts). */
  lite?: boolean;
  view: { width: number; height: number };
  people: DrawPerson[];
  doors: DoorSign[];
  target: Point | null;
  accent: string;
  now: number;
  reducedMotion: boolean;
  /** The app's font family, read from the page (see lobby-font.ts). */
  font: string;
  photos: PhotoCache;
  /** Room objects in use (steam rising), by id. See world-draw.ts. */
  objects?: ReadonlyMap<string, ObjectUse>;
  /** The target the interaction prompt selected (interact-targets.ts): ringed in the room. */
  interact?: {
    target: InteractTarget | null;
    /** The mouse is on it: only then is someone asleep outlined (themselves, never their bed). */
    pointed?: boolean;
    /** The free place at the end of a train near you. */ trainPlace?: Point | null;
  };
  /** The room's cats and dogs this frame (pets-layer.ts), drawn in among the people by `y`. */
  pets?: PetFrame;
  /** Milliseconds since the last frame, for eased effects (the lights dimming). */
  dtMs?: number;
  /** The lobby's season, whose moving decor and light are drawn with the room (season-decor.ts). */
  season?: SeasonId | null;
  /** The viewer's Plaza theme (lobby-theme.ts): its grade is in `art`; its moving layer is drawn here. */
  theme?: LobbyThemeId;
  /** Cinematic mode is on: no hints, rings or prompts, and of the labels only those it keeps (cinema.ts). */
  cinema?: CinemaChoices | null;
};

const FOCUS_COLOUR = "#e5533d";
const BREAK_COLOUR = "#2f9e6e";
const ROOM_CLOCK_COLOUR = "#f0a35e";
const R = AVATAR_RADIUS;
/** Personal timers say when they end but not how long they are: the ring assumes a default block. */
const RING_FOCUS_MS = 25 * 60_000;
const RING_BREAK_MS = 5 * 60_000;

/** Remaining share of a timer as an arc, 0 to 1. */
function ringShare(endsAt: number, plannedMs: number, now: number) {
  return Math.min(1, Math.max(0, (endsAt - now) / plannedMs));
}

/**
 * Whoever is on `carrier`'s back, drawn in the space their body is in right now: feet at the origin,
 * already hopping, bobbing and leaning with it. So the two never move apart, on any screen.
 */
function drawRider(ctx: CanvasRenderingContext2D, scene: Scene, rider: DrawPerson, bob: number) {
  const swing = rideSwing.get(rider.entry.person.sub);
  if (!swing) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.translate(swing.dx - rider.pos.x, -swing.lift - bob - rider.pos.y);
  drawCharacter(ctx, scene, rider);
  ctx.restore();
}

/** What floats over them: an emote, or what two people do together while it plays (together.ts). */
function shownEmote({ entry, pair }: DrawPerson, now: number) {
  const shown = emoteAt(entry, now);
  return shown && (shown.emote || pair) ? shown : null;
}

function drawCharacter(ctx: CanvasRenderingContext2D, scene: Scene, drawn: DrawPerson) {
  const { entry, pos, isYou, walking, facing } = drawn;
  const { now, reducedMotion, room } = scene;
  const person: LobbyPerson = entry.person;
  // The presenter's spot is a seat they stand on; a bed or hammock is lying, not sitting.
  const seat = person.seat === null ? undefined : room.seats.find((one) => one.id === person.seat);
  const pose = seatPose(seat);
  // On a back the legs hang as they do on a chair.
  const seated = (person.seat !== null && pose !== "stand") || drawn.ride !== undefined;
  const seed = figureSeed(person.sub);
  const shown = shownEmote(drawn, now);
  const body = reducedMotion
    ? null
    : (drawn.pair ?? emoteMotion(entry, now) ?? wardrobeMotion(person.sub, facing, now));
  const station = drawn.station?.pose ?? null;
  // Mini golf: standing at the ball, the figure takes a putting stance and holds the putter.
  const golf =
    room.id === "garden" && !seated && !walking ? golfPose(person.sub, isYou ? person.sub : null, pos, now) : null;
  // The animation layer (figure-anim.ts) blends every change of pose: walking, sitting, lying,
  // gestures, hands on a machine.
  const input = animInput(pos.x, pos.y, now, scene.dtMs ?? 16, reducedMotion);
  input.walking = walking;
  input.seated = seated && pose !== "lie" && !station?.ownSit;
  input.rest = restSpotOf(room, person);
  input.seat = person.seat;
  input.gesture = drawn.pair ? drawn.pair.gesture : gestureOf(shown);
  input.gestureMs = shown?.age ?? 0;
  input.hands = golf ? gripHands(golf.grip) : (drawn.pair?.hands ?? null);
  input.crouch = drawn.pair?.crouch ?? 0;
  input.station = station;
  input.lift = body?.lift ?? 0;
  input.turn = body?.turn ?? 0;
  // The inventory item in their hand (world-items.ts) moves them: standing only, and not mid-workout.
  // A cup from the machines (drink-hand.ts) waits in the other's place while they play with the item.
  const cupFree =
    drinkInHand(person.sub, person.status, now) !== null &&
    !golf &&
    !station?.hands &&
    !drawn.pair?.hands &&
    !drawn.ride &&
    !drawn.carrying &&
    pose !== "lie" &&
    !itemRunOn(person.sub, now);
  const held =
    (person.carry || person.card) &&
    !cupFree &&
    !seated &&
    !golf &&
    !station?.hands &&
    (!drawn.pair?.hands || drawn.pair.item)
      ? itemFrame({
          sub: person.sub,
          carry: person.carry || HELD_CARD_ID,
          card: person.card,
          x: pos.x,
          y: pos.y,
          facing,
          walking,
          seed,
          now,
          reduced: reducedMotion,
        })
      : null;
  // With someone beside them the hands are the pair's (together.ts).
  if (held && !drawn.pair?.hands) poseItem(held, input);
  const cup = cupFree ? poseDrink(person.sub, person.status, facing, seated, now, reducedMotion, input) : null;
  const anim = animateFigure(person.sub, input, seed);
  poseItemHead(held, anim.pose);
  tipHead(cup, anim.pose);
  // In a bed or hammock, or on the way in or out: drawn lying down instead.
  if (drawLying(ctx, scene, drawn, anim)) return;
  const bob = strideBob(strideOf(anim.pose, walking, now, seed));
  const hy = headY(seated, bob);
  const lean =
    leanFor(person.sub, anim.x, anim.y, scene.dtMs ?? 16, now, reducedMotion || seated) * (1 - (station?.hold ?? 0));
  if (station) drawStationPart(ctx, drawn, "under");

  // The light's shadow of them (and whoever is on their back), before their contact shadow.
  const tall = (seated ? 34 : 46) + (drawn.carrying ? RIDE_LIFT : 0);
  if (!drawn.ride && !(station && station.floor <= 0)) {
    const up = anim.lift + (seated ? 0 : jumpLift(person.sub, now, reducedMotion));
    ctx.globalAlpha = (isAway(person) ? 0.55 : 1) * (station ? station.floor : 1);
    castAt(ctx, anim.x, anim.y + R * 0.8, R * 0.62, tall, up, !seated);
    ctx.globalAlpha = 1;
  }

  ctx.save();
  ctx.translate(anim.x, anim.y);
  if (isAway(person)) ctx.globalAlpha = 0.55;

  // A hop (Space, jump.ts): drawn over the figure only; the ground position stays where it is.
  const jumpMs = seated ? null : jumpAge(person.sub, now);
  const hop = jumpMs === null ? null : jumpPose(jumpMs, reducedMotion);
  if (drawn.ride) {
    // In the carrier's space already (`drawRider`), with no floor of their own underfoot.
  } else if (hop) drawHopGround(ctx, hop, bob + anim.lift);
  else if (!station || station.floor > 0) {
    if (station) ctx.globalAlpha *= station.floor;
    drawContactShadow(ctx, bob + anim.lift);
  }
  // Your ring marks where you stand: on a seat it would lie round the chair, so it goes as you sit down.
  if (isYou && !scene.cinema && !drawn.ride && !(station && station.floor <= 0) && anim.pose.sit < 1) {
    ctx.save();
    ctx.globalAlpha *= 1 - anim.pose.sit;
    ctx.strokeStyle = scene.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, R * 0.75, R * 1.05, R * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (station) ctx.globalAlpha = isAway(person) ? 0.55 : 1;

  const up = anim.lift + (hop?.lift ?? 0);
  if (up !== 0) ctx.translate(0, -up);
  if (hop && hop.squash > 0) {
    ctx.translate(0, FEET);
    ctx.scale(1 + hop.squash, 1 - hop.squash);
    ctx.translate(0, -FEET);
  }
  if (anim.turn !== 0) {
    ctx.translate(0, R * 0.2);
    ctx.rotate(anim.turn);
    ctx.translate(0, -R * 0.2);
  }
  const paint = (c: CanvasRenderingContext2D) =>
    drawFigure(c, {
      avatar: person.avatar,
      initials: person.initials,
      photo: person.photo,
      facing: seated
        ? (seatFacing(room, person.seat) ?? facing)
        : (golf?.facing ?? (drawn.pair ? null : held?.face) ?? facing),
      seated,
      walking,
      now,
      reducedMotion,
      font: scene.font,
      photos: scene.photos,
      seed,
      lean,
      mood: drawn.pair?.mood ?? emoteMood(shown?.emote),
      talk: talkOf(entry.bubble?.text, entry.bubble ? now - entry.bubble.until + BUBBLE_MS : 0),
      moodK: shown ? moodEase(shown.age, EMOTE_MS) : 1,
      maskDown: emoteMaskDown(shown?.emote, shown?.age ?? 0, EMOTE_MS),
      pose: anim.pose,
      petApart: true,
    });
  // From behind, what they hold is on their far side.
  if (held?.back) drawHeldItem(ctx, held, up);
  if (cup?.back) drawDrink(ctx, cup);
  if (drawn.carrying && facing !== "up") drawRider(ctx, scene, drawn.carrying, bob);
  if (livingTarget(scene.interact?.target ?? null).sub === person.sub)
    outlined(
      ctx,
      scene.accent,
      scene.dpr,
      R * 5,
      paint,
      walking || shown || station || held || drawn.pair || hop
        ? null
        : { key: `${person.sub}|${facing}|${seated}`, now },
    );
  else paint(ctx);
  if (drawn.carrying && facing === "up") drawRider(ctx, scene, drawn.carrying, bob);
  // A chair seen from behind stands between us and whoever sits in it.
  if (seated && !drawn.ride && seat) {
    const m = ctx.getTransform?.();
    ctx.translate(-anim.x, -anim.y + up);
    drawSeatFront(ctx, room, seat, anim.pose.sit * 2 - 1, m ? Math.hypot(m.a, m.b) : 2);
    ctx.translate(anim.x, anim.y - up);
  }
  if (golf) drawPutter(ctx, golf);
  // Shown to someone beside them (together.ts), it goes where that pose holds it.
  const showing = drawn.pair?.item;
  held?.see();
  if (cup) seeDrink(cup);
  if (cup && !cup.back) drawDrink(ctx, cup);
  if (held && !held.back) {
    if (showing) ctx.translate(showing.x, showing.y);
    drawHeldItem(ctx, held, up);
    if (showing) ctx.translate(-showing.x, -showing.y);
  }

  // The focus ring: the person's own timer, or the room clock for someone at a desk.
  let ring: { share: number; colour: string } | null = null;
  if (person.focus?.ends_at) {
    const focusing = person.focus.status === "fokus";
    ring = {
      share: ringShare(Date.parse(person.focus.ends_at), focusing ? RING_FOCUS_MS : RING_BREAK_MS, now),
      colour: focusing ? FOCUS_COLOUR : BREAK_COLOUR,
    };
  } else if (seated && room.pomodoro && room.seats.find((seat) => seat.id === person.seat)?.kind === "desk") {
    const clock = pomodoroAt(now);
    ring = {
      share: ringShare(clock.endsAt, clock.plannedMs, now),
      colour: clock.phase === "focus" ? ROOM_CLOCK_COLOUR : BREAK_COLOUR,
    };
  }
  const labelled = scene.cinema?.status !== false;
  if (ring && labelled) {
    ctx.lineCap = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.arc(0, hy, HEAD_R + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = ring.colour;
    ctx.beginPath();
    ctx.arc(0, hy, HEAD_R + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ring.share);
    ctx.stroke();
  }

  if (isAway(person) && labelled) {
    ctx.fillStyle = "#fff";
    ctx.font = canvasFont(scene.font, R * 0.6, 700);
    ctx.textAlign = "left";
    const float = reducedMotion ? 0 : Math.sin(now / 500) * 2;
    ctx.fillText("zZ", R * 0.6, hy - R * 0.6 + float);
  }
  ctx.restore();
  if (!drawn.ride) sunlit(ctx, anim.x, anim.y + R * 0.8, tall);
  if (station) drawStationPart(ctx, drawn, "over");
}

/** How far a hop has them off the floor right now. */
function jumpLift(sub: string, now: number, reducedMotion: boolean): number {
  const age = jumpAge(sub, now);
  return age === null ? 0 : (jumpPose(age, reducedMotion)?.lift ?? 0);
}

/** Where the feet touch the floor in figure space (`GROUND` in figure-companion.ts). */
const FEET = R * 0.92;

/**
 * The floor under a hop: the contact shadow shrinking and fading as the figure rises, and after
 * landing a small dust puff either side of the feet.
 */
function drawHopGround(ctx: CanvasRenderingContext2D, hop: JumpPose, lift: number) {
  const alpha = ctx.globalAlpha;
  const k = 1 - 0.35 * hop.air;
  ctx.save();
  ctx.globalAlpha = alpha * (1 - 0.55 * hop.air);
  ctx.translate(0, R * 0.78);
  ctx.scale(k, k);
  ctx.translate(0, -R * 0.78);
  drawContactShadow(ctx, lift);
  ctx.restore();
  if (hop.dust === null || hop.dust >= 1) return;
  const t = hop.dust;
  // Out fast, then fading: ease-out on the spread, linear on the fade.
  const spread = 1 - (1 - t) * (1 - t);
  ctx.save();
  ctx.fillStyle = "rgba(226,220,206,1)";
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      ctx.globalAlpha = alpha * (1 - t) * (i === 0 ? 0.55 : 0.4);
      const x = side * (R * 0.55 + spread * R * (0.5 + i * 0.35));
      const y = FEET - spread * R * (0.12 + i * 0.1);
      ctx.beginPath();
      ctx.arc(x, y, R * (0.12 + spread * (0.14 - i * 0.03)), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The small body motion of the emote playing (`emoteBody`). None for interactions. */
function emoteMotion(entry: Entry, now: number): { lift: number; turn: number } | null {
  const shown = emoteAt(entry, now);
  if (!shown?.emote) return null;
  return emoteBody(emoteInfo(shown.emote).motion, shown.age, EMOTE_MS);
}

const grip: HandTargets = { lx: 0, ly: 0, rx: 0, ry: 0 };
/** Both hands on a putter's grip (figure space). */
function gripHands(point: { x: number; y: number }): HandTargets {
  grip.lx = point.x - 1.2;
  grip.ly = point.y;
  grip.rx = point.x + 1.2;
  grip.ry = point.y;
  return grip;
}

/** A seated person looks towards the furniture: at a desk we see their back. */
const seatFacing = (room: LobbyRoomDef, id: string | null): LobbyFacing | null =>
  room.seats.find((candidate) => candidate.id === id)?.facing ?? null;

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The display name on a tag, cut to 16 characters so people at neighbouring desks do not overlap. */
export function tagName(name: string): string {
  const cached = TAG_NAMES.get(name);
  if (cached !== undefined) return cached;
  const chars = Array.from(graphemes.segment(name.trim()), (part) => part.segment);
  const cut = chars.length > 16 ? `${chars.slice(0, 15).join("")}…` : chars.join("");
  // Drawn for everyone every frame; the segmenter is the slow part. A few hundred names at most.
  if (TAG_NAMES.size > 500) TAG_NAMES.clear();
  TAG_NAMES.set(name, cut);
  return cut;
}
/** The strip under the action bar, CSS pixels (its height and a little for a phone's safe area). */
const FRONT_WALL_MAX = 110;

const TAG_NAMES = new Map<string, string>();

/**
 * Text that stays the same size on screen whatever the zoom: `px` CSS pixels in room units,
 * rounded so the glyphs land on whole device pixels and stay crisp.
 */
const screenUnits = (px: number, scene: Pick<Scene, "camera" | "dpr">) =>
  Math.round(px * scene.dpr) / scene.dpr / scene.camera.scale;

function drawTag(ctx: CanvasRenderingContext2D, scene: Scene, drawn: DrawPerson) {
  const { entry, isYou, ride, carrying } = drawn;
  const raise = ride?.lift ?? drawn.station?.pose.lift ?? 0;
  let pos = ride || raise ? { x: drawn.pos.x + (ride?.dx ?? 0), y: drawn.pos.y - raise } : drawn.pos;
  const person = entry.person;
  // No tag in this shot: a bubble hangs where the tag would end, just over the head.
  if (scene.cinema?.tags === false)
    return pos.y - R * (person.seat || ride ? 1.87 : 2.17) - tagLift(scene.room, person);
  const size = screenUnits(11, scene);
  ctx.font = canvasFont(scene.font, size, 600);
  const badge = person.badge?.emoji || person.badge?.code || "";
  const focus = person.focus ? (person.focus.status === "fokus" ? " 🍅" : " ☕") : "";
  const name = tagName(person.name);
  const tag = `${badge ? `${badge} ` : ""}${name}${focus}`;
  const title = lobbyTitle(person.sub);
  const sub = screenUnits(9, scene);
  let textWidth = ctx.measureText(tag).width;
  if (title) {
    ctx.font = canvasFont(scene.font, sub, 400);
    textWidth = Math.max(textWidth, ctx.measureText(title).width);
    ctx.font = canvasFont(scene.font, size, 600);
  }
  const w = textWidth + size * 1.2;
  // Side by side with someone (together.ts): the two tags part instead of lying on each other.
  const part = drawn.pair?.tag;
  if (part && part.k > 0)
    pos = { x: pos.x + part.side * part.k * Math.max(0, w / 2 + size * 0.15 - part.half), y: pos.y };
  const line = size * 1.6;
  const h = title ? line + sub * 1.25 : line;
  const above = pos.y - R * (person.seat || ride ? 1.87 : 2.17) - h - tagLift(scene.room, person);
  const below = pos.y + R * 1.05;
  // At a machine on the wall it slides down under the feet as they step up (stations.ts `tagBelow`).
  const down = drawn.station?.def.tagBelow ? drawn.station.pose.hold : 0;
  const top = carrying ? below : above + (below - above) * down;
  ctx.globalAlpha = isAway(person) ? 0.7 : 1;
  ctx.fillStyle = isYou && !scene.cinema ? scene.accent : "rgba(22,24,32,0.72)";
  ctx.beginPath();
  ctx.roundRect(pos.x - w / 2, top, w, h, line / 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // The Collection name style they wear (components/cosmetics), plain white when none.
  const textY = top + line / 2 + size * 0.05;
  if (!drawNameText(ctx, lobbyNameStyle(person.sub), tag, pos.x, textY, w, size, scene.now, scene.reducedMotion)) {
    ctx.fillText(tag, pos.x, textY);
  }
  if (title) {
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = canvasFont(scene.font, sub, 400);
    ctx.fillText(title, pos.x, top + line + sub * 0.35);
  }
  ctx.globalAlpha = 1;
  return down > 0 ? above + h : top;
}

/** What they said, or null for the "..." while they type, in the bubble they picked (bubble-styles.ts). */
function drawBubble(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  { entry }: DrawPerson,
  text: string | null,
  x: number,
  bottom: number,
) {
  const { chat_bubble, color } = entry.person.avatar;
  bubbleScene.size = screenUnits(12, scene);
  bubbleScene.width = scene.room.size.width;
  bubbleScene.font = scene.font;
  bubbleScene.now = scene.now;
  bubbleScene.reducedMotion = scene.reducedMotion;
  drawChatBubble(ctx, bubbleScene, chat_bubble, color, text, x, bottom);
}
const bubbleScene: BubbleScene = { size: 1, width: 0, font: "", now: 0, reducedMotion: false };

function drawEmote(ctx: CanvasRenderingContext2D, scene: Scene, drawn: DrawPerson, top: number) {
  const emote = shownEmote(drawn, scene.now);
  if (!emote) return;
  const pair = emote.emote ? undefined : drawn.pair;
  const dx = pair ? pair.glyphX : R * 1.3;
  const life = pair ? pair.glyphMs : EMOTE_MS;
  if (dx === null || emote.age >= life) return;
  const float = scene.reducedMotion ? 0 : (emote.age / EMOTE_MS) * 18;
  ctx.globalAlpha = scene.reducedMotion ? 1 : 1 - Math.max(0, emote.age / life - 0.7) / 0.3;
  const pop = scene.reducedMotion ? 1 : Math.min(1, 0.6 + emote.age / 200);
  ctx.font = canvasFont(scene.font, R * 1.3 * pop);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(pair?.glyph ?? emote.glyph, drawn.pos.x + (drawn.ride?.dx ?? 0) + dx, top - float);
  ctx.globalAlpha = 1;
}

/**
 * Over each door: where it goes, and on the Hallway how many are inside and whether it is full.
 * Drawn in the wall above the door, at screen size like the other labels.
 */
function drawDoorSign(ctx: CanvasRenderingContext2D, scene: Scene, { door, count }: DoorSign) {
  const target = roomById(door.to);
  const size = screenUnits(11, scene);
  const full = count !== null && count >= target.capacity;
  const label =
    scene.room.id === "hallway"
      ? `${target.emoji} ${target.name}${count === null ? "" : ` · ${count}/${target.capacity}`}`
      : `${target.emoji} ${target.name}`;
  ctx.font = canvasFont(scene.font, size, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const w = ctx.measureText(label).width + size * 1.2;
  const h = size * 1.8;
  const side = doorSide(scene.room, door);
  // Top doors carry their sign above the door frame, bottom doors above the floor strip, side
  // doors beside them, inside the room.
  const cx =
    side === "left" ? door.x + door.w + w / 2 + 8 : side === "right" ? door.x - w / 2 - 8 : door.x + door.w / 2;
  const cy = side === "top" ? door.y - 50 : side === "bottom" ? door.y - h * 0.9 : door.y - h * 0.2;
  ctx.fillStyle = "rgba(22,24,32,0.82)";
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, size * 0.4);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText(label, cx, cy + size * 0.05);
  if (full) {
    const tag = "FULL";
    const tw = ctx.measureText(tag).width + size;
    ctx.fillStyle = "#c81e2c";
    ctx.beginPath();
    ctx.roundRect(cx - tw / 2, cy + h / 2 + size * 0.3, tw, h * 0.9, size * 0.3);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(tag, cx, cy + h / 2 + size * 0.3 + h * 0.45);
  }
}

function drawAreaLabels(ctx: CanvasRenderingContext2D, scene: Scene) {
  const size = screenUnits(10, scene);
  ctx.font = canvasFont(scene.font, size, 700);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const seen = viewBox(scene.camera, scene.view);
  // A label starts in the area's corner and is at most this wide.
  const reach = 260 / scene.camera.scale;
  for (const area of scene.room.areas) {
    if (!boxInView(seen, { x: area.x, y: area.y, w: reach, h: size * 3 })) continue;
    const label = `${area.emoji} ${area.name}${area.link ? " ›" : ""}`;
    const w = ctx.measureText(label).width + size;
    const h = size * 1.7;
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.beginPath();
    ctx.roundRect(area.x + 6, area.y + 6, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = "#3a3a3a";
    ctx.fillText(label, area.x + 6 + size / 2, area.y + 6 + h / 2);
  }
}

/** Whoever just came in stands at the spot until their arrival effect lets them go (arrival-fx.ts), tag and all. */
function holdArrivals(people: DrawPerson[], now: number, reducedMotion: boolean) {
  for (const one of people) {
    const { arrival, person } = one.entry;
    if (!arrival || one.ride || one.station || person.seat) continue;
    const k = arrivalShift(arrival, person.avatar.arrival, now, reducedMotion);
    if (k >= 1) continue;
    // Your own place is held by the canvas already, with the camera on it.
    if (!one.isYou) one.pos = { x: lerp(arrival.x, one.pos.x, k), y: lerp(arrival.y, one.pos.y, k) };
    if (k <= 0) one.walking = false;
  }
}

/**
 * One frame: the painted room, hints, people back to front, then their tags, bubbles and emotes on
 * top. Every step runs guarded (draw-guard.ts): a painter that throws loses only its own part of
 * the frame, never the rest, and never leaves canvas state behind for the frames after it.
 */
export function drawScene(ctx: CanvasRenderingContext2D, shown: Scene) {
  const { cinema } = shown;
  const scene = cinema ? { ...shown, interact: undefined, target: null } : shown;
  const { camera, dpr, room, view } = scene;
  const seen = viewBox(camera, view);
  holdArrivals(scene.people, scene.now, scene.reducedMotion);
  trackDepth(ctx);
  // Anything a painter left saved in an earlier frame (outside a guard) goes before we start.
  unwindTo(ctx, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  const k = camera.scale * dpr;
  // Under the room's own (opaque) picture the ground would be painted twice: on a phone that is a
  // whole screen of wasted pixels every frame.
  const covered =
    camera.x >= 0 && camera.y >= 0 && seen.x1 <= room.size.width - 1 / k && seen.y1 <= room.size.height - 1 / k;
  const ground = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#1c1f26";
    ctx.fillRect(0, 0, view.width * dpr, view.height * dpr);
  };
  if (!covered) ground();
  // The painted room lands on whole device pixels so it never shimmers as the camera glides; the
  // people and everything else stay on the exact camera, so they move smoothly. At its own scale
  // the layer is copied pixel for pixel; mid-zoom (or past its size cap) it is scaled, smoothly.
  guarded(ctx, "room layer", () => {
    const layer = scene.art.frame(k, scene.now);
    if (!layer.image) return covered ? ground() : undefined;
    const exact = sameScale(layer.scale, k);
    const f = exact ? 1 : k / layer.scale;
    ctx.setTransform(f, 0, 0, f, Math.round(-camera.x * k), Math.round(-camera.y * k));
    ctx.imageSmoothingEnabled = !exact;
    ctx.drawImage(layer.image, 0, 0);
    // The camera keeps the room's front edge above the action bar: under the bar its front wall
    // carries on down, instead of an empty strip. Only for that strip, not round a room smaller than the view.
    const gap = (seen.y1 - room.size.height) * camera.scale;
    if (gap > 0 && gap <= FRONT_WALL_MAX && camera.y > -1) {
      const { width, height } = canvasSize(room, layer.scale);
      const down = Math.ceil(((gap + 2) * dpr) / f);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(layer.image, 0, height - 2, width, 1, 0, height - 1, width, down);
      ctx.fillStyle = "rgba(28, 31, 38, 0.32)";
      ctx.fillRect(0, height - 1, width, down);
    }
  });
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(k, 0, 0, k, -camera.x * k, -camera.y * k);
  guarded(ctx, "light", () => {
    beginLight(ctx, {
      room,
      now: scene.now,
      camera,
      k,
      dark: darkness(room, scene.now, scene.dtMs ?? 16, scene.reducedMotion),
      blinds: blindsAt(room, scene.now, scene.reducedMotion),
      lite: scene.lite ?? false,
    });
    drawSunlit(ctx, room, scene.now, scene.reducedMotion, seen);
  });
  const signs = cinema?.signs !== false;
  if (signs) guarded(ctx, "area labels", () => drawAreaLabels(ctx, scene));
  for (const sign of signs ? scene.doors : [])
    // Room for the sign itself, which hangs beside or over its door.
    if (boxInView(seen, sign.door, 60 + 220 / camera.scale))
      guarded(ctx, "door sign", () => drawDoorSign(ctx, scene, sign));

  guarded(ctx, "objects", () => drawObjects(ctx, scene));
  guarded(ctx, "easter eggs", () => drawEggsBelow(ctx, scene));
  guarded(ctx, "item floor", () => drawItemFloor(ctx, room, scene.now));
  const season = scene.season;
  if (season) guarded(ctx, "season decor", () => drawSeasonLive(ctx, { ...scene, season }));
  const critters = {
    room,
    now: scene.now,
    dtMs: scene.dtMs ?? 16,
    people: scene.people.map((p) => p.pos),
    reducedMotion: scene.reducedMotion,
    view: seen,
  };
  guarded(ctx, "critters", () => drawCrittersBelow(ctx, critters));
  const target = scene.target;
  if (target)
    guarded(ctx, "walk target", () => {
      ctx.strokeStyle = scene.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(target.x, target.y + R * 0.75, 8, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    });

  const trainPlace = scene.interact?.trainPlace;
  if (trainPlace)
    guarded(ctx, "train place", () => drawTrainPlace(ctx, trainPlace, scene.accent, scene.now, scene.reducedMotion));

  const people = [...scene.people].sort((a, b) => a.pos.y - b.pos.y);
  const pets = scene.pets && { ...scene.pets, outlined: livingTarget(scene.interact?.target ?? null).pet, dpr };
  if (pets) guarded(ctx, "pet cushions", () => drawPetFloor(ctx, pets.cushions));
  let pet = 0;
  // Companions stand where they stand, not where their people do: drawn in among everyone by `y`.
  let companions: ReturnType<typeof stepCompanions> = [];
  guarded(ctx, "companions", () => {
    companions = stepCompanions(scene, seen);
  });
  let companion = 0;
  for (const person of people) {
    guarded(ctx, "companions", () => {
      companion = drawCompanionsUntil(ctx, companions, companion, person.pos.y);
    });
    if (pets)
      guarded(ctx, "pets", () => {
        pet = drawPetsUntil(ctx, pets, pet, person.pos.y, scene.accent);
      });
    // Someone on a back is drawn with whoever carries them.
    if (!person.ride && figureInView(seen, person.pos))
      guarded(ctx, "character", () => {
        const { arrival, person: who } = person.entry;
        const effect = who.avatar.arrival;
        const p = arrivalPhase(arrival, effect, scene.now, scene.reducedMotion);
        if (p === null || !arrival || effect === "none") drawCharacter(ctx, scene, person);
        else drawArriving(ctx, effect, p, arrival, person.pos, () => drawCharacter(ctx, scene, person));
      });
  }
  if (pets) guarded(ctx, "pets", () => void drawPetsUntil(ctx, pets, pet, Infinity, scene.accent));
  guarded(ctx, "companions", () => void drawCompanionsUntil(ctx, companions, companion, Infinity));
  if (cinema?.status !== false)
    for (const person of people) guarded(ctx, "status", () => drawStatus(ctx, scene, person));
  // Plasters from the first aid kits, on heads (world-office-kit.ts); free while nobody wears one.
  guarded(ctx, "plasters", () => drawPlasters(ctx, people, room, scene.now));
  if (!scene.reducedMotion) guarded(ctx, "together", () => drawTogetherFx(ctx, people, scene.now));
  guarded(ctx, "critters", () => drawCrittersAbove(ctx, critters));
  guarded(ctx, "airborne", () => drawAirborne(ctx, room, scene.now));
  // Lights off: the night tint goes over the room and everyone in it; labels stay bright on top.
  let dark = 0;
  guarded(ctx, "darkness", () => {
    dark = darkness(room, scene.now, scene.dtMs ?? 16, scene.reducedMotion);
    drawDarkness(ctx, room, dark);
  });
  if (season) guarded(ctx, "season light", () => drawSeasonLight(ctx, { ...scene, season, dark }));
  const theme = scene.theme;
  if (theme && theme !== "classic")
    guarded(ctx, "theme live", () => {
      const { camera: cam } = scene;
      const view = { x: cam.x, y: cam.y, w: scene.view.width / cam.scale, h: scene.view.height / cam.scale };
      drawThemeLive(ctx, theme, view, scene.now, scene.reducedMotion);
    });
  if (scene.interact?.target)
    guarded(ctx, "interact outline", () =>
      drawInteractOutline(ctx, {
        room,
        target: scene.interact!.target,
        accent: scene.accent,
        k,
        dpr,
      }),
    );
  if (pets) guarded(ctx, "pet overlays", () => drawPetOverlays(ctx, pets, scene));
  if (cinema?.bubbles !== false)
    guarded(ctx, "sayings", () => drawSayings(ctx, scene.now, scene.font, (px) => screenUnits(px, scene)));
  for (const person of people) {
    if (!labelInView(seen, person.pos, camera.scale)) continue;
    guarded(ctx, "name tag", () => {
      const top = drawTag(ctx, scene, person);
      if (cinema?.bubbles === false) return;
      const x = person.pos.x + (person.ride?.dx ?? 0);
      drawEmote(ctx, scene, person, top);
      const bubble = bubbleAt(person.entry, scene.now);
      if (bubble || typingAt(person.entry, scene.now)) drawBubble(ctx, scene, person, bubble, x, top);
    });
  }
}
