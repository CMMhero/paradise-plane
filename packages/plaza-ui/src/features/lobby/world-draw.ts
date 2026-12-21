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
} from "@plaza/contracts";
import { drawFigure } from "./figure-draw";
import { canvasFont } from "./lobby-font";
import type { DrawPerson, Scene } from "./lobby-draw";
import { drawReception } from "./reception-draw";
import { beddingOf } from "./room-art-world";
import { drawVehicles } from "./vehicles-draw";
import { drawMinigolf } from "./minigolf-draw";
import { drawAmbientBelow, drawSteam, drawWindowWeather } from "./world-ambient";
import { drawCamera, drawCeilingCameras, drawMonitorBank, drawSunlight } from "./world-fx";
import { objectHandler, objectVerb } from "./world-objects";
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
  return seat.kind === "podium" ? "stand" : "sit";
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
        const blink = use.left < 900 && Math.floor(t / 150) % 2 === 0;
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
        ctx.fillStyle = "#e9b824";
        const drop = Math.min(1, use.progress * 2);
        ctx.fillRect(x + w * 0.3, y + 16 + drop * h * 0.62, w * 0.14, h * 0.07);
      }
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
      if (Math.floor(t / 500) % 2 === 0) {
        ctx.fillStyle = "#3fb68b";
        ctx.fillRect(x + 8, y + 26, 6, 3);
      }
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

const CULL_MARGIN = 140;

/** Effects of objects in use and anything handlers draw on their objects. Before people, so people stand in front. */
export function drawObjects(ctx: CanvasRenderingContext2D, scene: Scene) {
  drawAmbientBelow(ctx, scene);
  drawSunlight(ctx, scene.room, scene.now, scene.reducedMotion);
  drawWindowWeather(ctx, scene.room, scene.now, scene.reducedMotion);
  drawCeilingCameras(ctx, scene.room, scene.now, scene.reducedMotion);
  // The garage's trucks and forklift, the lobby's receptionist (v2.35).
  drawVehicles(ctx, scene.room, scene.now, scene.reducedMotion);
  drawReception(ctx, scene.room, { ...scene, people: scene.people.map((p) => p.pos) });
  // The garden's mini golf: flags, the windmill, everyone's balls and your aim (minigolf-draw.ts).
  drawMinigolf(ctx, scene.room, scene.now);
  // Objects well outside the camera are skipped (the margin covers glows and light that spill out).
  const { camera, view } = scene;
  const x0 = camera.x - CULL_MARGIN;
  const y0 = camera.y - CULL_MARGIN;
  const x1 = camera.x + view.width / camera.scale + CULL_MARGIN;
  const y1 = camera.y + view.height / camera.scale + CULL_MARGIN;
  for (const object of scene.room.objects) {
    if (object.x > x1 || object.y > y1 || object.x + object.w < x0 || object.y + object.h < y0) continue;
    // A broken widget never takes the room down with it, nor leaves its canvas state behind.
    guarded(ctx, `object ${object.kind}`, () => drawObjectEffect(ctx, scene, object));
    const draw = objectHandler(object)?.draw;
    if (draw) guarded(ctx, `object ${object.kind}`, () => draw(ctx, object, scene.now));
  }
}

/** The object E would use: a pulsing outline and its verb over it. */
export function drawObjectFocus(ctx: CanvasRenderingContext2D, scene: Scene) {
  const object = scene.focusObject;
  if (!object) return;
  const pulse = scene.reducedMotion ? 0 : Math.sin(scene.now / 300) * 2;
  ctx.strokeStyle = scene.accent;
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 2;
  ctx.strokeRect(object.x - 4 - pulse, object.y - 4 - pulse, object.w + 8 + pulse * 2, object.h + 8 + pulse * 2);
  ctx.setLineDash([]);
  const size = screenUnits(11, scene);
  // Screens and racks show their name (which rack is which); machines what they do.
  const kind = objectKind(object.kind);
  const label = `${kind.emoji} ${kind.mode === "local" && object.label ? object.label : objectVerb(object)}`;
  ctx.font = canvasFont(scene.font, size, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const tw = ctx.measureText(label).width + size * 1.2;
  const th = size * 1.8;
  const cx = Math.min(Math.max(object.x + object.w / 2, tw / 2 + 4), scene.room.size.width - tw / 2 - 4);
  // Over the object, or under it when it is in the top wall.
  const cy = object.y - th > 4 ? object.y - th / 2 - 6 : object.y + object.h + th / 2 + 6;
  ctx.fillStyle = "rgba(22,24,32,0.82)";
  ctx.beginPath();
  ctx.roundRect(cx - tw / 2, cy - th / 2, tw, th, size * 0.4);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText(label, cx, cy + size * 0.05);
}

/**
 * A person lying on a bed or hammock: their head on the pillow, tucked in, with Zzz. Returns false
 * (and draws nothing) for anyone not lying down, so the caller draws them as usual.
 */
export function drawLying(ctx: CanvasRenderingContext2D, scene: Scene, drawn: DrawPerson): boolean {
  const { room, now, reducedMotion } = scene;
  const person = drawn.entry.person;
  const seat = seatOfPerson(room, person);
  if (seatPose(seat) !== "lie" || !seat) return false;
  const index = room.seats.indexOf(seat);
  const t = reducedMotion ? 0 : now;
  ctx.save();
  ctx.translate(drawn.pos.x, drawn.pos.y);
  const figure = {
    avatar: person.avatar,
    initials: person.initials,
    photo: person.photo,
    facing: "down" as const,
    seated: true,
    walking: false,
    now,
    reducedMotion,
    font: scene.font,
    photos: scene.photos,
  };
  if (seat.kind === "bed") {
    ctx.translate(0, -12);
    drawFigure(ctx, figure);
    ctx.fillStyle = beddingOf(index);
    ctx.fillRect(-28, 4, 56, 52);
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(-28, 4, 56, 6);
  } else {
    // A hammock sways; the sleeper lies across it, head to the left.
    ctx.rotate(Math.sin(t / 900) * 0.04);
    ctx.save();
    ctx.translate(-18, -2);
    ctx.rotate(-Math.PI / 2);
    drawFigure(ctx, figure);
    ctx.restore();
    ctx.fillStyle = "#e5533d";
    ctx.fillRect(-6, -12, 50, 26);
    ctx.fillStyle = "#e9b824";
    for (let i = 0; i < 3; i++) ctx.fillRect(-6, -8 + i * 8, 50, 3);
  }
  if (drawn.isYou) {
    ctx.strokeStyle = scene.accent;
    ctx.lineWidth = 2.5;
    if (seat.kind === "bed") ctx.strokeRect(-34, -28, 68, 100);
    else ctx.strokeRect(-50, -20, 100, 40);
  }
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (let i = 0; i < 3; i++) {
    const phase = reducedMotion ? i / 3 : (((t / 1400 + i / 3) % 1) + 1) % 1;
    ctx.globalAlpha = reducedMotion ? 0.9 : 1 - phase;
    ctx.font = canvasFont(scene.font, R * (0.45 + phase * 0.4), 700);
    ctx.fillText("z", 12 + phase * 14, -26 - phase * 24);
  }
  ctx.restore();
  return true;
}

/** How much higher a name tag sits over someone lying down (their head is on the pillow, above the seat). */
export function tagLift(room: LobbyRoomDef, person: LobbyPerson): number {
  return seatPose(seatOfPerson(room, person)) === "lie" ? 16 : 0;
}

/**
 * What someone holds after using something (a cup), beside their hand, while it lasts; else 📺
 * while they watch a video on one of the room's TVs (watch together).
 */
export function drawStatus(ctx: CanvasRenderingContext2D, scene: Scene, drawn: DrawPerson) {
  const status = drawn.entry.person.status;
  const live = status && Date.parse(status.until) > scene.now ? status : null;
  const sub = drawn.entry.person.sub;
  // Presenting in the meeting room outranks anything held.
  const glyph = isPresenting(sub) ? "🖥️" : live ? STATUS_INFO[live.kind].glyph : isWatching(sub) ? "📺" : null;
  if (!glyph) return;
  if (seatPose(seatOfPerson(scene.room, drawn.entry.person)) === "lie") return;
  const bob = scene.reducedMotion ? 0 : Math.round(Math.sin(scene.now / 400) * 1.5);
  ctx.font = canvasFont(scene.font, R * 0.85);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(glyph, drawn.pos.x + R * 0.95, drawn.pos.y - R * 0.35 + bob);
}
