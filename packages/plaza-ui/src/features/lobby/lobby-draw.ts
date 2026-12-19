import {
  AVATAR_RADIUS,
  pomodoroAt,
  type LobbyAvatar,
  type LobbyPerson,
  type LobbyRoomDef,
  type Seat,
} from "@plaza/contracts";
import { bubbleAt, emoteAt, EMOTE_MS, type Camera, type Entry, type Point } from "./lobby-state";

export type DrawPerson = { entry: Entry; pos: Point; isYou: boolean; walking: boolean };

export type Scene = {
  room: LobbyRoomDef;
  art: CanvasImageSource;
  camera: Camera;
  /** Device pixels per CSS pixel. */
  dpr: number;
  view: { width: number; height: number };
  people: DrawPerson[];
  /** Free seats worth a hint: near you, or the one you are walking to. */
  seats: { seat: Seat; active: boolean }[];
  target: Point | null;
  accent: string;
  now: number;
  reducedMotion: boolean;
};

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const FOCUS_COLOUR = "#e5533d";
const BREAK_COLOUR = "#2f9e6e";
const ROOM_CLOCK_COLOUR = "#f0a35e";
const R = AVATAR_RADIUS;
/** Personal timers say when they end but not how long they are: the ring assumes a default block. */
const RING_FOCUS_MS = 25 * 60_000;
const RING_BREAK_MS = 5 * 60_000;

function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + amount * 255)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function headPath(ctx: CanvasRenderingContext2D, shape: LobbyAvatar["shape"], r: number) {
  ctx.beginPath();
  if (shape === "blob") ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.6);
  else ctx.arc(0, 0, r, 0, Math.PI * 2);
}

function ears(ctx: CanvasRenderingContext2D, shape: LobbyAvatar["shape"], r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  if (shape === "cat") {
    for (const side of [-1, 1]) {
      ctx.moveTo(side * r * 0.95, -r * 0.2);
      ctx.lineTo(side * r * 0.75, -r * 1.35);
      ctx.lineTo(side * r * 0.2, -r * 0.85);
    }
  } else if (shape === "bear") {
    for (const side of [-1, 1]) {
      ctx.moveTo(side * r * 0.72 + r * 0.38, -r * 0.78);
      ctx.arc(side * r * 0.72, -r * 0.78, r * 0.38, 0, Math.PI * 2);
    }
  } else if (shape === "bunny") {
    for (const side of [-1, 1]) {
      ctx.moveTo(side * r * 0.42 + r * 0.24, -r * 1.3);
      ctx.ellipse(side * r * 0.42, -r * 1.3, r * 0.24, r * 0.62, side * 0.15, 0, Math.PI * 2);
    }
  } else {
    return;
  }
  ctx.fill();
}

/** Remaining share of a timer as an arc, 0 to 1. */
function ringShare(endsAt: number, plannedMs: number, now: number) {
  return Math.min(1, Math.max(0, (endsAt - now) / plannedMs));
}

function drawCharacter(ctx: CanvasRenderingContext2D, scene: Scene, { entry, pos, isYou, walking }: DrawPerson) {
  const { now, reducedMotion, room } = scene;
  const person: LobbyPerson = entry.person;
  const seated = person.seat !== null;
  const step = walking && !reducedMotion ? Math.sin(now / 90) : 0;
  const bob = walking && !reducedMotion ? Math.abs(step) * 1.5 : 0;
  const body = person.avatar.color;
  const headR = R * 0.72;
  const headY = seated ? -R * 0.55 : -R * 0.85 - bob;

  ctx.save();
  ctx.translate(pos.x, pos.y);
  if (person.idle) ctx.globalAlpha = 0.55;

  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath();
  ctx.ellipse(0, R * 0.75, R * 0.8, R * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isYou) {
    ctx.strokeStyle = scene.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, R * 0.75, R * 1.05, R * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (!seated) {
    ctx.fillStyle = shade(body, -0.35);
    ctx.fillRect(-R * 0.45, R * 0.35 + step * 2, R * 0.32, R * 0.42);
    ctx.fillRect(R * 0.13, R * 0.35 - step * 2, R * 0.32, R * 0.42);
  }
  ctx.fillStyle = body;
  ctx.strokeStyle = shade(body, -0.3);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-R * 0.62, -R * 0.2 - bob, R * 1.24, seated ? R * 0.75 : R * 0.7, R * 0.3);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(0, headY);
  ears(ctx, person.avatar.shape, headR, shade(body, -0.12));
  ctx.fillStyle = shade(body, 0.12);
  headPath(ctx, person.avatar.shape, headR);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (person.avatar.face === "initials") {
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${headR * 0.9}px ${FONT}`;
    ctx.fillText(person.initials, 0, 1);
  } else {
    ctx.font = `${headR * 1.2}px ${FONT}`;
    ctx.fillText(person.avatar.face, 0, 1.5);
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
  if (ring) {
    ctx.lineCap = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.arc(0, 0, headR + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = ring.colour;
    ctx.beginPath();
    ctx.arc(0, 0, headR + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ring.share);
    ctx.stroke();
  }
  ctx.restore();

  if (person.idle) {
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${R * 0.6}px ${FONT}`;
    ctx.textAlign = "left";
    const float = reducedMotion ? 0 : Math.sin(now / 500) * 2;
    ctx.fillText("zZ", R * 0.6, headY - R * 0.6 + float);
  }
  ctx.restore();
}

/** "Rina Wijaya Kusuma" → "Rina K.": short enough that people at neighbouring desks do not overlap. */
export function tagName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0] ?? "";
  const short = first.length > 12 ? `${first.slice(0, 11)}…` : first;
  return words.length > 1 ? `${short} ${String.fromCodePoint(words.at(-1)!.codePointAt(0)!).toUpperCase()}.` : short;
}

/** Text that stays the same size on screen whatever the zoom: `px` CSS pixels in room units. */
const screenUnits = (px: number, camera: Camera) => px / camera.scale;

function drawTag(ctx: CanvasRenderingContext2D, scene: Scene, { entry, pos, isYou }: DrawPerson) {
  const person = entry.person;
  const size = screenUnits(11, scene.camera);
  ctx.font = `600 ${size}px ${FONT}`;
  const badge = person.badge?.emoji || person.badge?.code || "";
  const focus = person.focus ? (person.focus.status === "fokus" ? " 🍅" : " ☕") : "";
  const name = tagName(person.name);
  const tag = `${badge ? `${badge} ` : ""}${name}${focus}`;
  const w = ctx.measureText(tag).width + size * 1.2;
  const h = size * 1.6;
  const top = pos.y - R * (person.seat ? 1.75 : 2.05) - h;
  ctx.globalAlpha = person.idle ? 0.7 : 1;
  ctx.fillStyle = isYou ? scene.accent : "rgba(22,24,32,0.72)";
  ctx.beginPath();
  ctx.roundRect(pos.x - w / 2, top, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tag, pos.x, top + h / 2 + size * 0.05);
  ctx.globalAlpha = 1;
  return top;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

function drawBubble(ctx: CanvasRenderingContext2D, scene: Scene, text: string, x: number, bottom: number) {
  const size = screenUnits(12, scene.camera);
  ctx.font = `400 ${size}px ${FONT}`;
  const lines = wrap(ctx, text, size * 14);
  const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
  const padX = size * 0.7;
  const padY = size * 0.5;
  const w = widest + padX * 2;
  const h = lines.length * size * 1.25 + padY * 2;
  const left = Math.min(Math.max(x - w / 2, 4), scene.room.size.width - w - 4);
  const top = bottom - h - size * 0.6;
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, size * 0.8);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - size * 0.4, top + h - 0.5);
  ctx.lineTo(x, top + h + size * 0.5);
  ctx.lineTo(x + size * 0.4, top + h - 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#171717";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  lines.forEach((line, i) => ctx.fillText(line, left + padX, top + padY + i * size * 1.25));
}

function drawEmote(ctx: CanvasRenderingContext2D, scene: Scene, entry: Entry, pos: Point, top: number) {
  const emote = emoteAt(entry, scene.now);
  if (!emote) return;
  const float = scene.reducedMotion ? 0 : (emote.age / EMOTE_MS) * 18;
  ctx.globalAlpha = scene.reducedMotion ? 1 : 1 - Math.max(0, emote.age / EMOTE_MS - 0.7) / 0.3;
  const pop = scene.reducedMotion ? 1 : Math.min(1, 0.6 + emote.age / 200);
  ctx.font = `${R * 1.3 * pop}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(emote.glyph, pos.x + R * 1.3, top - float);
  ctx.globalAlpha = 1;
}

function drawSeatHint(ctx: CanvasRenderingContext2D, scene: Scene, seat: Seat, active: boolean) {
  const pulse = scene.reducedMotion ? 0 : Math.sin(scene.now / 300) * 2;
  ctx.strokeStyle = active ? scene.accent : "rgba(255,255,255,0.85)";
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(seat.x, seat.y + R * 0.4, R * 0.95 + pulse, R * 0.5 + pulse / 2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawAreaLabels(ctx: CanvasRenderingContext2D, scene: Scene) {
  const size = screenUnits(10, scene.camera);
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (const area of scene.room.areas) {
    const label = `${area.emoji} ${area.name}${area.link ? " ↗" : ""}`;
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

/** One frame: the painted room, hints, people back to front, then their tags, bubbles and emotes on top. */
export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { camera, dpr, room, view } = scene;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#1c1f26";
  ctx.fillRect(0, 0, view.width * dpr, view.height * dpr);
  const k = camera.scale * dpr;
  ctx.setTransform(k, 0, 0, k, -camera.x * k, -camera.y * k);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(scene.art, 0, 0, room.size.width, room.size.height);
  drawAreaLabels(ctx, scene);

  for (const { seat, active } of scene.seats) drawSeatHint(ctx, scene, seat, active);
  if (scene.target) {
    ctx.strokeStyle = scene.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(scene.target.x, scene.target.y + R * 0.75, 8, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const people = [...scene.people].sort((a, b) => a.pos.y - b.pos.y);
  for (const person of people) drawCharacter(ctx, scene, person);
  for (const person of people) {
    const top = drawTag(ctx, scene, person);
    drawEmote(ctx, scene, person.entry, person.pos, top);
    const bubble = bubbleAt(person.entry, scene.now);
    if (bubble) drawBubble(ctx, scene, bubble, person.pos.x, top);
  }
}
