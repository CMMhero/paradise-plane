import { boxInView, viewBox } from "./cull";
import { guarded } from "./draw-guard";
import {
  AVATAR_RADIUS,
  floorOf,
  floorById,
  objectKind,
  STATUS_INFO,
  type LobbyPerson,
  type LobbyRoomDef,
  type ObjectUse,
  type RoomObject,
  type Seat,
  isPrivateSeat,
} from "@plaza/contracts";
import { lieShown, type FigureAnim, type RestSpot } from "./figure-anim";
import { restPose } from "./figure-draw";
import { drawResting, drawSwings } from "./figure-rest";
import { drawSeatSprings } from "./prop-seats";
import { besideSeat } from "./seat-way";
import { canvasFont } from "./lobby-font";
import type { DrawPerson, Scene } from "./lobby-draw";
import { drawMotes } from "./motes";
import { beginNudges, drawNudged } from "./nudge";
import { isNudgy } from "./nudge-kinds";
import { drawPanels, drawTerminal, drawVendingIdle } from "./screens-live";
import { drawCashier } from "./cashier-draw";
import { drawReception } from "./reception-draw";
import { drawVacuum } from "./vacuum";
import { drawVehicles } from "./vehicles-draw";
import { drawMinigolf } from "./minigolf-draw";
import { drawAmbientBelow, drawSteam, drawWindowWeather } from "./world-ambient";
import { drawCamera, drawCeilingCameras, drawMonitorBank, drawSunlight } from "./world-fx";
import { shownAct } from "./act";
import { cupShown } from "./drink-hand";
import { drawGates } from "./world-machines";
import { objectHandler } from "./world-objects";
import { isWatching } from "./watch-store";
import { isPresenting } from "./share-store";

/**
 * The moving parts of the world, drawn every frame on top of the still room art: steam from a
 * coffee machine in use, a microwave's light, a lift's floor display, the glow of screens, people
 * asleep in beds and hammocks, and what someone holds after using something (a cup).
 * lobby-draw.ts calls these; each is a no-op for rooms without the thing it draws.
 */

const R = AVATAR_RADIUS;

/** How a person sits on a seat kind: on it, lying down, or standing (the presenter's spot). */
export function seatPose(seat: Pick<Seat, "kind"> | null | undefined): "sit" | "lie" | "stand" | null {
  if (!seat) return null;
  if (seat.kind === "bed" || seat.kind === "hammock") return "lie";
  return seat.kind === "podium" || isPrivateSeat(seat) ? "stand" : "sit";
}

const seatOfPerson = (room: LobbyRoomDef, person: LobbyPerson): Seat | null =>
  person.seat === null ? null : (room.seats.find((seat) => seat.id === person.seat) ?? null);

/** Text at a fixed screen size, whatever the zoom (see lobby-draw.ts). */
const screenUnits = (px: number, scene: Pick<Scene, "camera" | "dpr">) =>
  Math.round(px * scene.dpr) / scene.dpr / scene.camera.scale;

function usageOf(scene: Scene, object: RoomObject): { progress: number; left: number } | null {
  const use: ObjectUse | undefined = scene.objects?.get(object.id);
  if (!use || use.until <= scene.now) return null;
  const busy = objectKind(object.kind).busyMs;
  const left = use.until - scene.now;
  return { progress: busy > 0 ? Math.min(1, Math.max(0, 1 - left / busy)) : 1, left };
}

/** A machine's steam: soft puffs (world-ambient.ts), held still with reduced motion. */
function steam(ctx: CanvasRenderingContext2D, x: number, y: number, now: number, still: boolean) {
  drawSteam(ctx, x, y, still ? 600 : now, 1.6);
}

function drawObjectEffect(ctx: CanvasRenderingContext2D, scene: Scene, object: RoomObject) {
  const { now, reducedMotion: still } = scene;
  const t = still ? 0 : now;
  const use = usageOf(scene, object);
  const { x, y, w, h } = object;
  switch (object.kind) {
    case "coffee":
      if (use) {
        steam(ctx, x + w * 0.5, y + h * 0.5, now, still);
        ctx.fillStyle = "#3fb68b";
        ctx.fillRect(x + w * 0.1, y + h * 0.12, 4, 4);
        // The cup fills.
        ctx.fillStyle = "#6b4226";
        const fill = h * 0.16 * use.progress;
        ctx.fillRect(x + w * 0.42, y + h * 0.74 - fill, w * 0.16, fill);
      }
      return;
    case "water":
      if (use) {
        ctx.fillStyle = "#e6f6ff";
        for (let i = 0; i < 3; i++) {
          const phase = still ? i / 3 : (((t / 700 + i / 3) % 1) + 1) % 1;
          ctx.fillRect(x + w * (0.35 + i * 0.1), y + h * 0.32 * (1 - phase), 3, 3);
        }
      }
      return;
    case "microwave":
      if (use) {
        const blink = use.left < 900 && Math.floor(t / 250) % 2 === 0;
        ctx.fillStyle = use.left < 900 ? (blink ? "#ffd166" : "#2b2b33") : "#f0a35e";
        ctx.globalAlpha = 0.85;
        ctx.fillRect(x + 6, y + 7, w * 0.62 - 4, h - 16);
        ctx.globalAlpha = 1;
        // The plate turns: a dot going round.
        const angle = t / 300;
        ctx.fillStyle = "#7a4b2a";
        ctx.fillRect(x + w * 0.33 + Math.cos(angle) * 8 - 3, y + h * 0.45 + Math.sin(angle) * 3 - 2, 6, 4);
        if (use.left < 900) {
          ctx.font = canvasFont(scene.font, screenUnits(10, scene), 700);
          ctx.textAlign = "center";
          ctx.fillStyle = "#ffffff";
          ctx.fillText("beep!", x + w / 2, y - 6);
        }
      }
      return;
    case "vending":
      if (use) {
        // Pushed off its shelf, it falls and rattles in the tray until a hand takes it (touch.ts).
        const s = use.progress * 2;
        if (s > 1.3) return;
        const fall = Math.max(0, s - 0.25);
        const tray = y + h * 0.84;
        const top = y + 16;
        const g = Math.min(1, fall / 0.42);
        const bounce = g < 1 ? 0 : Math.abs(Math.sin((fall - 0.42) * 16)) * 4 * Math.exp(-(fall - 0.42) * 8);
        ctx.fillStyle = "#e9b824";
        ctx.fillRect(x + w * 0.3, top + (tray - top) * g * g - bounce, w * 0.14, h * 0.06);
      } else if (!still) drawVendingIdle(ctx, object, now);
      return;
    case "screen": {
      // A slow light sweeping down glass screens; whiteboards and cork boards stay still.
      if ((object.variant === "wall" || object.variant === "monitor" || !object.variant) && !still) {
        const sweep = (t / 3000) % 1;
        ctx.fillStyle = "rgba(126,224,255,0.08)";
        ctx.fillRect(x + 5, y + 5 + sweep * (h - 16), w - 10, 6);
      }
      return;
    }
    case "terminal":
      if (!objectHandler(object)?.draw) drawTerminal(ctx, object, now, still);
      return;
    case "lift": {
      const floor = floorById(floorOf(scene.room.id));
      ctx.font = canvasFont(scene.font, 10, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffb347";
      ctx.fillText(floor.short, x + w / 2, y + 8.5);
      return;
    }
    case "camera":
      // The hallway's camera sweeps like the ceiling ones; the office's monitor bank flickers.
      if (object.bind === "cctv-wall") drawMonitorBank(ctx, object, now, still);
      else drawCamera(ctx, x + w / 2, y + 2, now, still);
      return;
    case "shelf":
      return;
  }
}

/** Whether an object has parts drawn every frame (`drawLiveParts`): its silhouette can change. */
export const hasLiveParts = (object: RoomObject): boolean =>
  object.kind === "camera" || objectHandler(object)?.draw !== undefined;

/** The parts of an object that are drawn every frame, by themselves: with its still art, all of it (thing-outline.ts). */
export function drawLiveParts(ctx: CanvasRenderingContext2D, object: RoomObject, now: number, still: boolean): void {
  if (object.kind === "camera" && object.bind !== "cctv-wall")
    drawCamera(ctx, object.x + object.w / 2, object.y + 2, now, still);
  objectHandler(object)?.draw?.(ctx, object, now);
}

const CULL_MARGIN = 140;
/** Kinds that never draw past their own box, and cost enough to be skipped the moment they are out of sight. */
const TIGHT: ReadonlySet<RoomObject["kind"]> = new Set(["aquarium"]);
/** The floor shadow under a tank pokes out this far. */
const TIGHT_MARGIN = 10;

/** Effects of objects in use and anything handlers draw on their objects. Before people, so people stand in front. */
export function drawObjects(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { camera, view } = scene;
  const seen = viewBox(camera, view);
  drawAmbientBelow(ctx, scene);
  drawSunlight(ctx, scene.room, scene.now, scene.reducedMotion, seen);
  drawWindowWeather(ctx, scene.room, scene.now, scene.reducedMotion);
  drawCeilingCameras(ctx, scene.room, scene.now, scene.reducedMotion);
  // The garage's trucks and forklift, the lobby's receptionist (v2.35).
  drawVehicles(ctx, scene.room, scene.now, scene.reducedMotion, seen);
  drawPanels(ctx, scene.room, scene.now, scene.reducedMotion, seen);
  const feet = scene.people.map((p) => p.pos);
  drawReception(ctx, scene.room, { ...scene, people: feet });
  drawCashier(ctx, scene.room, { ...scene, people: feet });
  drawGates(ctx, scene.room, feet, scene.now, seen);
  // The garden's mini golf: flags, the windmill, everyone's balls and your aim (minigolf-draw.ts).
  drawMinigolf(ctx, scene.room, scene.now);
  // What someone just got out of: a hammock still swinging, a cushion coming back up.
  drawSwings(ctx, scene.now);
  drawSeatSprings(ctx, scene.room, scene.now);
  // Objects well outside the camera are skipped (the margin covers glows and light that spill out).
  const nudged = beginNudges(scene.room, scene.now);
  const k = camera.scale * scene.dpr;
  for (const object of scene.room.objects) {
    if (!boxInView(seen, object, TIGHT.has(object.kind) || object.bind === "fishtank" ? TIGHT_MARGIN : CULL_MARGIN))
      continue;
    // A broken widget never takes the room down with it, nor leaves its canvas state behind.
    guarded(ctx, `object ${object.kind}`, () => drawObjectEffect(ctx, scene, object));
    const draw = objectHandler(object)?.draw;
    if (isNudgy(object)) {
      guarded(ctx, `object ${object.bind}`, () =>
        drawNudged(ctx, object, scene.people, scene.now, nudged, scene.reducedMotion, k, () =>
          draw?.(ctx, object, scene.now),
        ),
      );
      continue;
    }
    if (draw) guarded(ctx, `object ${object.kind}`, () => draw(ctx, object, scene.now));
  }
  guarded(ctx, "motes", () => drawMotes(ctx, scene.room.id, scene.now, seen));
  guarded(ctx, "vacuum", () => drawVacuum(ctx, scene, seen));
}

/** The bed or hammock `person` lies on, as figure-rest.ts draws it, or null. */
export function restSpotOf(room: LobbyRoomDef, person: LobbyPerson): RestSpot | null {
  const seat = seatOfPerson(room, person);
  if (!seat || seatPose(seat) !== "lie") return null;
  const out = besideSeat(room, seat);
  const hammock = seat.kind === "hammock";
  return {
    x: seat.x,
    y: seat.y,
    kind: hammock ? "hammock" : "bed",
    index: room.seats.indexOf(seat),
    side: Math.sign(hammock ? out.y - seat.y : out.x - seat.x) || 1,
  };
}

/**
 * A person lying on a bed or hammock, or getting in or out of one (figure-rest.ts, driven by the
 * animation layer's `anim`). Returns false (and draws nothing) for anyone up and about, so the
 * caller draws them as usual. Without `anim`, someone on a bed is drawn fully lying down.
 */
export function drawLying(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  drawn: DrawPerson,
  anim?: FigureAnim,
  lean = 0,
): boolean {
  if (anim) return drawResting(ctx, scene, drawn, anim, lean);
  const rest = restSpotOf(scene.room, drawn.entry.person);
  if (!rest) return false;
  return drawResting(ctx, scene, drawn, { lie: 1, rest, pose: restPose(), x: rest.x, y: rest.y });
}

/** How much higher a name tag sits over someone lying down (their head is on the pillow, above the seat). */
export function tagLift(room: LobbyRoomDef, person: LobbyPerson): number {
  return 16 * lieShown(person.sub, seatPose(seatOfPerson(room, person)) === "lie" ? 1 : 0);
}

/**
 * What someone holds after using something (a cup), beside their hand, while it lasts; else 📺
 * while they watch a video on one of the room's TVs (watch together).
 */
export function drawStatus(ctx: CanvasRenderingContext2D, scene: Scene, drawn: DrawPerson) {
  const status = drawn.entry.person.status;
  // Food is in the hand and the mouth (act-food.ts).
  if (!isPresenting(drawn.entry.person.sub) && shownAct(drawn.entry.person.sub, scene.now)?.startsWith("eat:")) return;
  // A cup poured by the machines is in the hand itself (drink-hand.ts), once it is poured.
  if (status && !isPresenting(drawn.entry.person.sub) && cupShown(drawn.entry.person.sub, status, scene.now)) return;
  // On a machine or at a table the body says it (stations.ts); a glyph would only cover the hands.
  const live = status && !drawn.station && Date.parse(status.until) > scene.now ? status : null;
  const sub = drawn.entry.person.sub;
  // Presenting in the meeting room outranks anything held.
  const glyph = isPresenting(sub) ? "🖥️" : live ? STATUS_INFO[live.kind].glyph : isWatching(sub) ? "📺" : null;
  if (!glyph) return;
  if (seatPose(seatOfPerson(scene.room, drawn.entry.person)) === "lie") return;
  const bob = scene.reducedMotion ? 0 : Math.round(Math.sin(scene.now / 400) * 1.5);
  ctx.font = canvasFont(scene.font, R * 0.85);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const { pos, ride } = drawn;
  ctx.fillText(glyph, pos.x + (ride?.dx ?? 0) + R * 0.95, pos.y - (ride?.lift ?? 0) - R * 0.35 + bob);
}
