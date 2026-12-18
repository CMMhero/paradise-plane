import {
  AVATAR_RADIUS,
  EMOTE_GLYPH,
  LOBBY_SIZE,
  ZONES,
  type LobbyAvatar,
  type LobbyPerson,
  type Zone,
} from "@plaza/contracts";
import { bubbleAt, emoteAt, EMOTE_MS, type Entry, type Point } from "./lobby-state";

/** Colours read from the Space theme, as CSS strings the canvas accepts. */
export type Palette = {
  floor: string;
  zone: string;
  furniture: string;
  line: string;
  text: string;
  textSoft: string;
  accent: string;
};

export type DrawPerson = {
  entry: Entry;
  pos: Point;
  isYou: boolean;
};

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Text no smaller than 11 screen pixels, in lobby units. */
const textUnits = (px: number, scale: number) => Math.max(px, 11 / scale);

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function shapePath(ctx: CanvasRenderingContext2D, shape: LobbyAvatar["shape"], r: number) {
  ctx.beginPath();
  if (shape === "circle") ctx.arc(0, 0, r, 0, Math.PI * 2);
  else ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.72);
}

function withAlpha(ctx: CanvasRenderingContext2D, alpha: number, draw: () => void) {
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * alpha;
  draw();
  ctx.globalAlpha = before;
}

function drawFurniture(ctx: CanvasRenderingContext2D, zone: Zone, palette: Palette) {
  ctx.fillStyle = palette.furniture;
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1.5;
  const box = (x: number, y: number, w: number, h: number, r = 6) => {
    roundRect(ctx, zone.x + x, zone.y + y, w, h, r);
    ctx.fill();
    ctx.stroke();
  };
  const disc = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(zone.x + x, zone.y + y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  withAlpha(ctx, 0.85, () => {
    switch (zone.id) {
      case "focus":
        box(20, 150, 90, 34);
        box(140, 150, 90, 34);
        box(20, 60, 34, 70);
        box(196, 60, 34, 70);
        break;
      case "meeting":
        disc(185, 135, 48);
        for (let i = 0; i < 6; i += 1) {
          const angle = (i / 6) * Math.PI * 2;
          disc(185 + Math.cos(angle) * 72, 135 + Math.sin(angle) * 72, 11);
        }
        break;
      case "pantry":
        box(20, 70, 250, 30);
        box(40, 140, 80, 50);
        box(170, 140, 80, 50);
        break;
      case "arcade":
        box(30, 80, 50, 70);
        box(110, 80, 50, 70);
        box(190, 80, 50, 70);
        disc(145, 185, 14);
        break;
    }
  });
}

export function drawRoom(ctx: CanvasRenderingContext2D, palette: Palette, scale: number) {
  const { width, height } = LOBBY_SIZE;
  ctx.fillStyle = palette.floor;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1 / scale;
  withAlpha(ctx, 0.35, () => {
    ctx.beginPath();
    for (let x = 40; x < width; x += 40) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 40; y < height; y += 40) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  });

  const label = textUnits(13, scale);
  for (const zone of ZONES) {
    withAlpha(ctx, 0.7, () => {
      ctx.fillStyle = palette.zone;
      roundRect(ctx, zone.x, zone.y, zone.w, zone.h, 18);
      ctx.fill();
    });
    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 1.5;
    roundRect(ctx, zone.x, zone.y, zone.w, zone.h, 18);
    ctx.stroke();
    drawFurniture(ctx, zone, palette);
    ctx.font = `600 ${label}px ${FONT}`;
    ctx.fillStyle = palette.textSoft;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`${zone.emoji} ${zone.name}`, zone.x + 12, zone.y + 10);
  }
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

function drawBubble(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  bottom: number,
  palette: Palette,
  scale: number,
) {
  const size = textUnits(12, scale);
  ctx.font = `400 ${size}px ${FONT}`;
  const lines = wrap(ctx, text, size * 14);
  const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
  const padX = 8;
  const padY = 6;
  const w = widest + padX * 2;
  const h = lines.length * size * 1.25 + padY * 2;
  const left = Math.min(Math.max(x - w / 2, 4), LOBBY_SIZE.width - w - 4);
  const top = bottom - h - 6;
  ctx.fillStyle = palette.floor;
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 5, top + h - 0.5);
  ctx.lineTo(x, top + h + 6);
  ctx.lineTo(x + 5, top + h - 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = palette.text;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  lines.forEach((line, i) => ctx.fillText(line, left + padX, top + padY + i * size * 1.25));
}

export function drawPerson(
  ctx: CanvasRenderingContext2D,
  { entry, pos, isYou }: DrawPerson,
  palette: Palette,
  scale: number,
  now: number,
  reducedMotion: boolean,
) {
  const person: LobbyPerson = entry.person;
  const r = AVATAR_RADIUS;
  ctx.save();
  ctx.translate(pos.x, pos.y);
  if (person.idle) ctx.globalAlpha = 0.5;

  ctx.fillStyle = "#000";
  withAlpha(ctx, 0.16, () => {
    ctx.beginPath();
    ctx.ellipse(0, r * 0.85, r * 0.95, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  if (isYou) {
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 3;
    shapePath(ctx, person.avatar.shape, r + 5);
    ctx.stroke();
  }
  ctx.fillStyle = person.avatar.color;
  shapePath(ctx, person.avatar.shape, r);
  ctx.fill();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (person.avatar.face === "initials") {
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${r * 0.95}px ${FONT}`;
    ctx.fillText(person.initials, 0, 1);
  } else {
    ctx.font = `${r * 1.15}px ${FONT}`;
    ctx.fillText(person.avatar.face, 0, 1.5);
  }

  const tagSize = textUnits(12, scale);
  ctx.font = `600 ${tagSize}px ${FONT}`;
  const focusMark = person.focus ? (person.focus.status === "fokus" ? " 🍅" : " ☕") : "";
  const tag = `${person.name}${focusMark}`;
  const tagW = ctx.measureText(tag).width + 14;
  const tagH = tagSize + 8;
  const tagY = -r - 8 - tagH;
  ctx.fillStyle = palette.floor;
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-tagW / 2, tagY, tagW, tagH, tagH / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = palette.text;
  ctx.fillText(tag, 0, tagY + tagH / 2 + 0.5);

  if (person.idle) {
    ctx.fillStyle = palette.textSoft;
    ctx.font = `700 ${tagSize}px ${FONT}`;
    ctx.textAlign = "left";
    const bob = reducedMotion ? 0 : Math.sin(now / 500) * 2;
    ctx.fillText("zZ", r * 0.6, -r * 0.5 + bob);
    ctx.textAlign = "center";
  }
  ctx.restore();

  // Overlays sit above the tag and are drawn at full opacity so an idle person's words stay legible.
  ctx.save();
  ctx.translate(pos.x, pos.y);
  const emote = emoteAt(entry, now);
  if (emote) {
    const float = reducedMotion ? 0 : (emote.age / EMOTE_MS) * 16;
    ctx.globalAlpha = reducedMotion ? 1 : 1 - Math.max(0, emote.age / EMOTE_MS - 0.7) / 0.3;
    ctx.font = `${r * 1.2}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(EMOTE_GLYPH[emote.emote], r * 1.3, -r * 0.3 - float);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  const bubble = bubbleAt(entry, now);
  if (bubble) drawBubble(ctx, bubble, pos.x, pos.y + tagY, palette, scale);
}
