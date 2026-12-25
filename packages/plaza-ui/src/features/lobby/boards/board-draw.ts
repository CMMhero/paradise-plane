import type { FocusMe, RoomObject } from "@plaza/contracts";
import { fullDate } from "../../common/time";
import { FOCUS_KEY, focusQueries } from "../../focus/use-focus";
import { canvasFont, FALLBACK_FONT, fontFamilyOf } from "../lobby-font";
import { drawIdleScreen } from "../screen-idle";
import { playFrame } from "../world-play";
import { boardFeed, type BoardKey, type BoardSlot } from "./board-feed";
import { changelogSeen, isUnseen, releaseDay, topLines } from "./changelog-format";
import {
  agoLabel,
  dueLabel,
  dueStatus,
  DUE_COLORS,
  firstName,
  fitText,
  focusFace,
  leaderRows,
  linkHost,
  officeToday,
  paperAt,
  sortByDue,
  STICKY_PAPER,
  urgentCount,
  wrapText,
} from "./board-format";

/**
 * The live miniatures the widget screens paint in the room, in room units, every frame. Each
 * painter reads the board feed (which fetches on the first read and when stale) and draws what is
 * cached: a skeleton until the first answer, a short line when the board is off, empty or failing.
 * Purely local: what one person's screens show is never sent anywhere.
 */

type Rect = { x: number; y: number; w: number; h: number };
type Ctx = CanvasRenderingContext2D;

const INK = "#1f2328";
const GLASS = "#0f2436";
const GLASS_TEXT = "#e8f4ff";
const GLASS_DIM = "#8fb3cc";
const CORK = "#c9a16b";
const ACCENT = "#ffd166";

let family = FALLBACK_FONT;
let familyAt = -Infinity;
/** The person's Space font, read again every few seconds (canvas text does not inherit CSS). */
function font(px: number, weight: number | "normal" = "normal") {
  const t = Date.now();
  if (t - familyAt > 10_000 && typeof document !== "undefined") {
    familyAt = t;
    family = fontFamilyOf(document.body ?? document.documentElement);
  }
  return canvasFont(family, px, weight);
}

const measurer = (ctx: Ctx) => (text: string) => ctx.measureText(text).width;

/** The glass or paper area of a screen variant, inside its frame (see room-art-world.ts). */
export function screenArea(o: RoomObject): Rect {
  switch (o.variant) {
    case "board":
      return { x: o.x + 4, y: o.y + 4, w: o.w - 8, h: o.h - 8 };
    case "projector":
      return { x: o.x + 8, y: o.y + 12, w: o.w - 16, h: o.h - 24 };
    case "whiteboard":
      return { x: o.x + 4, y: o.y + 4, w: o.w - 8, h: o.h - 12 };
    default:
      return { x: o.x + 5, y: o.y + 5, w: o.w - 10, h: o.h - 10 };
  }
}

function clip(ctx: Ctx, r: Rect) {
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
}

function text(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  px: number,
  color: string,
  weight: number | "normal" = "normal",
  maxWidth?: number,
  align: CanvasTextAlign = "left",
) {
  ctx.font = font(px, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  ctx.fillText(maxWidth === undefined ? value : fitText(value, maxWidth, measurer(ctx)), x, y);
}

/** Pulsing bars while a board has nothing to show yet. */
function skeleton(ctx: Ctx, r: Rect, now: number, color: string, rows = 3) {
  ctx.globalAlpha = 0.35 + 0.2 * Math.sin(now / 400);
  ctx.fillStyle = color;
  const gap = r.h / (rows + 1);
  for (let i = 0; i < rows; i++)
    ctx.fillRect(r.x + 8, r.y + gap * (i + 0.6), (r.w - 16) * (i % 2 ? 0.6 : 0.85), Math.max(3, gap * 0.35));
  ctx.globalAlpha = 1;
}

/** One centred line in place of the board's content: off, empty or failing. */
function notice(ctx: Ctx, r: Rect, line: string, color: string) {
  text(
    ctx,
    line,
    r.x + r.w / 2,
    r.y + r.h / 2 - Math.min(9, r.h * 0.14) / 2,
    Math.min(9, r.h * 0.14),
    color,
    600,
    r.w - 12,
    "center",
  );
}

/** Skeleton, off and error states shared by every board. Returns true when it drew one of them. */
function stateOf<K extends BoardKey>(
  ctx: Ctx,
  r: Rect,
  slot: BoardSlot<K>,
  now: number,
  color: string,
  off: string,
): boolean {
  if (slot.data) return false;
  if (slot.status === "off") notice(ctx, r, off, color);
  else if (slot.status === "error") notice(ctx, r, "Couldn't load this. Retrying…", color);
  else skeleton(ctx, r, now, color);
  return true;
}

/** No host feeds this board (Plaza on its own): its screen is off, and idles like the TVs. */
function idles(ctx: Ctx, r: Rect, key: BoardKey, now: number): boolean {
  if (boardFeed.peek(key).status !== "off") return false;
  drawIdleScreen(ctx, r, now, playFrame()?.reducedMotion ?? false);
  return true;
}

function glass(ctx: Ctx, r: Rect) {
  ctx.fillStyle = GLASS;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

function cork(ctx: Ctx, r: Rect) {
  ctx.fillStyle = CORK;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

type Note = { paper: string; title: string; body?: string; ink?: string };

/**
 * Up to `notes.length` paper notes laid out in one or two rows inside `r`, each pinned, with a bold
 * first line and a wrapped body.
 */
function paintNotes(ctx: Ctx, r: Rect, notes: readonly Note[], opts: { rows?: number; pin?: boolean } = {}) {
  if (notes.length === 0) return;
  const rows = Math.min(opts.rows ?? (r.h > 60 && notes.length > 3 ? 2 : 1), notes.length);
  const cols = Math.ceil(notes.length / rows);
  const gap = 4;
  const w = (r.w - gap * (cols + 1)) / cols;
  const h = (r.h - gap * (rows + 1)) / rows;
  const titlePx = Math.max(5, Math.min(8, h * 0.2));
  const bodyPx = Math.max(4.5, titlePx * 0.85);
  notes.forEach((note, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    // A slight tilt per note, so the board looks pinned by hand.
    const tilt = ((i * 37) % 5) - 2;
    const x = r.x + gap + col * (w + gap);
    const y = r.y + gap + row * (h + gap) + (tilt > 0 ? 1 : 0);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(x + 1.5, y + 1.5, w, h);
    ctx.fillStyle = note.paper;
    ctx.fillRect(x, y, w, h);
    if (opts.pin !== false) {
      ctx.fillStyle = "#c81e2c";
      ctx.fillRect(x + w / 2 - 1.5, y + 0.5, 3, 3);
    }
    const ink = note.ink ?? INK;
    const pad = Math.max(2, w * 0.06);
    text(ctx, note.title, x + pad, y + pad + 2, titlePx, ink, 700, w - pad * 2);
    if (note.body) {
      ctx.font = font(bodyPx);
      const lines = wrapText(
        note.body,
        w - pad * 2,
        Math.max(1, Math.floor((h - pad * 2 - titlePx - 3) / (bodyPx * 1.2))),
        measurer(ctx),
      );
      lines.forEach((line, n) => text(ctx, line, x + pad, y + pad + 3 + titlePx + n * bodyPx * 1.2, bodyPx, ink));
    }
  });
}

/** Wall screen 1: the office clock, today's date and your focus timer. */
export function drawClock(ctx: Ctx, o: RoomObject, now: number) {
  const r = screenArea(o);
  clip(ctx, r);
  glass(ctx, r);
  const date = new Date(now);
  const clockPx = r.h * 0.4;
  text(ctx, clockOf(date), r.x + r.w / 2, r.y + r.h * 0.08, clockPx, GLASS_TEXT, 700, undefined, "center");
  text(ctx, fullDate(date), r.x + r.w / 2, r.y + r.h * 0.5, r.h * 0.13, GLASS_DIM, 600, r.w * 0.9, "center");

  // Your timer, along the bottom: the shared focus cache first (the Focus app updates it at once).
  const slot = boardFeed.read("focus");
  const cached = focusQueries.getQueryData<FocusMe>(FOCUS_KEY);
  const fetchedAt = focusQueries.getQueryState(FOCUS_KEY)?.dataUpdatedAt || slot.at || now;
  const face = focusFace(cached ?? slot.data, now, fetchedAt);
  const strip = { x: r.x, y: r.y + r.h * 0.7, w: r.w, h: r.h * 0.3 };
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.fillRect(strip.x, strip.y, strip.w, strip.h);
  const pad = r.w * 0.06;
  const px = r.h * 0.13;
  const y = strip.y + (strip.h - px) / 2;
  if (slot.status === "off" && !cached) {
    text(ctx, "Focus is off", r.x + r.w / 2, y, px, GLASS_DIM, 600, r.w - pad * 2, "center");
  } else if (face) {
    const colour = face.phase === "break" ? "#7ee0ff" : ACCENT;
    text(ctx, face.label, r.x + pad, y, px, colour, 700, r.w * 0.5);
    const big = r.h * 0.2;
    const at = strip.y + (strip.h - big) / 2;
    text(ctx, face.time, r.x + r.w - pad, at, big, face.running ? GLASS_TEXT : GLASS_DIM, 700, r.w * 0.42, "right");
  } else if (cached || slot.data) {
    text(ctx, "Tap to focus", r.x + r.w / 2, y, px, GLASS_DIM, 700, r.w - pad * 2, "center");
  } else {
    skeleton(ctx, strip, now, GLASS_DIM, 1);
  }
}

const clockFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});
const clockOf = (date: Date) => clockFormat.format(date);

/** Wall screen 2: this season's top three and where you stand. */
export function drawLeaderboard(ctx: Ctx, o: RoomObject, now: number) {
  const r = screenArea(o);
  clip(ctx, r);
  if (idles(ctx, r, "leaderboard", now)) return;
  glass(ctx, r);
  const head = r.h * 0.17;
  text(ctx, "This season", r.x + 6, r.y + 4, head, ACCENT, 700, r.w - 12);
  const body = { x: r.x, y: r.y + head + 6, w: r.w, h: r.h - head - 8 };
  const slot = boardFeed.read("leaderboard");
  if (stateOf(ctx, body, slot, now, GLASS_DIM, "Leaderboard is off")) return;
  const { top, me } = leaderRows(slot.data, 3);
  if (top.length === 0) {
    notice(ctx, body, "Nobody has XP this season yet", GLASS_DIM);
    return;
  }
  const rows = [...top, ...(me ? [me] : [])];
  const rowH = body.h / Math.max(3, rows.length);
  const px = Math.min(rowH * 0.7, 11);
  rows.forEach((row, i) => {
    const y = body.y + i * rowH;
    if (row.isMe) {
      ctx.fillStyle = "rgba(255,209,102,0.18)";
      ctx.fillRect(body.x + 3, y, body.w - 6, rowH - 1);
    }
    const medal = row.rank === 1 ? "#ffd166" : row.rank === 2 ? "#cfd8dc" : row.rank === 3 ? "#e0a370" : GLASS_DIM;
    text(ctx, row.rank ? `#${row.rank}` : "–", body.x + 6, y + (rowH - px) / 2, px, medal, 700);
    text(
      ctx,
      row.isMe ? "You" : firstName(row.name),
      body.x + 6 + px * 2.6,
      y + (rowH - px) / 2,
      px,
      GLASS_TEXT,
      row.isMe ? 700 : 600,
      body.w * 0.5,
    );
    text(ctx, `${row.xp} XP`, body.x + body.w - 6, y + (rowH - px) / 2, px, GLASS_DIM, 600, body.w * 0.3, "right");
  });
}

/** Announcements on a wall screen: the newest two, with how long ago. */
export function drawAnnouncementsScreen(ctx: Ctx, o: RoomObject, now: number) {
  const r = screenArea(o);
  clip(ctx, r);
  if (idles(ctx, r, "announcements", now)) return;
  glass(ctx, r);
  const head = r.h * 0.17;
  text(ctx, "Announcements", r.x + 6, r.y + 4, head, ACCENT, 700, r.w - 12);
  const body = { x: r.x, y: r.y + head + 6, w: r.w, h: r.h - head - 8 };
  const slot = boardFeed.read("announcements");
  if (stateOf(ctx, body, slot, now, GLASS_DIM, "No announcements here")) return;
  const items = slot.data!.slice(0, 2);
  if (items.length === 0) {
    notice(ctx, body, "No announcements yet", GLASS_DIM);
    return;
  }
  const rowH = body.h / 2;
  const px = Math.min(rowH * 0.38, 10);
  items.forEach((item, i) => {
    const y = body.y + i * rowH;
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(body.x + 4, y, body.w - 8, rowH - 2);
    text(ctx, item.text, body.x + 8, y + 2, px, GLASS_TEXT, 600, body.w - 16);
    text(
      ctx,
      [item.from, agoLabel(item.postedAt, now)].filter(Boolean).join(" · "),
      body.x + 8,
      y + 4 + px,
      px * 0.85,
      GLASS_DIM,
      "normal",
      body.w - 16,
    );
  });
}

/** Announcements on a cork notice board: the newest ones as pinned notes. */
export function drawAnnouncementsBoard(ctx: Ctx, o: RoomObject, now: number) {
  const r = screenArea(o);
  clip(ctx, r);
  cork(ctx, r);
  const slot = boardFeed.read("announcements");
  if (stateOf(ctx, r, slot, now, "#5a3e1b", "Notice board")) return;
  const items = slot.data!.slice(0, 3);
  if (items.length === 0) {
    notice(ctx, r, "No notices yet", "#5a3e1b");
    return;
  }
  paintNotes(
    ctx,
    r,
    items.map((item, i) => ({
      paper: i === 0 ? "#f4f1ea" : paperAt(i),
      title: agoLabel(item.postedAt, now) || "Notice",
      body: item.text,
    })),
  );
}

/** The office team board: your open work, the most urgent first, coloured by how due it is. */
export function drawMyWork(ctx: Ctx, o: RoomObject, now: number) {
  const r = screenArea(o);
  clip(ctx, r);
  cork(ctx, r);
  const slot = boardFeed.read("myWork");
  const head = Math.min(9, r.h * 0.16);
  if (stateOf(ctx, r, slot, now, "#5a3e1b", "Work items are not connected")) return;
  const today = officeToday(new Date(now));
  const items = sortByDue(slot.data!);
  const urgent = urgentCount(items, today);
  text(ctx, `My work · ${items.length}`, r.x + 4, r.y + 3, head, "#3b2610", 700, r.w * 0.6);
  if (urgent > 0) text(ctx, `${urgent} due`, r.x + r.w - 4, r.y + 3, head, "#a3121f", 700, r.w * 0.35, "right");
  const body = { x: r.x, y: r.y + head + 4, w: r.w, h: r.h - head - 4 };
  if (items.length === 0) {
    notice(ctx, body, "All clear", "#3b2610");
    return;
  }
  paintNotes(
    ctx,
    body,
    items.slice(0, 3).map((item) => {
      const colors = DUE_COLORS[dueStatus(item.targetDate, today)];
      return {
        paper: colors.paper,
        ink: colors.ink,
        title: item.ref,
        body: dueLabel(item.targetDate, today) || item.name,
      };
    }),
    { rows: 1 },
  );
}

/** The training room's screen and whiteboard: your stickies as colourful notes. */
export function drawStickies(ctx: Ctx, o: RoomObject, now: number) {
  const r = screenArea(o);
  clip(ctx, r);
  const slot = boardFeed.read("stickies");
  const dim = "#5b6670";
  if (stateOf(ctx, r, slot, now, dim, "Stickies are not connected")) return;
  // A portrait board takes three, one under another.
  const tall = r.h > r.w;
  const notes = slot.data!.slice(0, tall ? 3 : r.w > 260 ? 6 : 4);
  if (notes.length === 0) {
    notice(ctx, r, "No stickies yet. Tap to add one", dim);
    return;
  }
  if (o.variant === "whiteboard") {
    // Over the still art's marker scribbles.
    ctx.fillStyle = "#fbfbf8";
    ctx.fillRect(r.x, r.y, r.w, r.h);
  }
  paintNotes(
    ctx,
    r,
    notes.map((note) => ({
      paper: note.color ?? STICKY_PAPER,
      title: note.title || note.text || "Sticky",
      body: note.title ? note.text : "",
    })),
    { pin: o.variant !== "whiteboard", ...(tall && { rows: notes.length }) },
  );
}

/** The garden board: your quick links as cards. */
export function drawQuickLinks(ctx: Ctx, o: RoomObject, now: number) {
  const r = screenArea(o);
  clip(ctx, r);
  cork(ctx, r);
  const slot = boardFeed.read("quickLinks");
  if (stateOf(ctx, r, slot, now, "#5a3e1b", "Quick links are not connected")) return;
  const links = slot.data!.slice(0, 4);
  if (links.length === 0) {
    notice(ctx, r, "No quick links yet", "#3b2610");
    return;
  }
  paintNotes(
    ctx,
    r,
    links.map((link, i) => ({ paper: paperAt(i), title: link.title, body: linkHost(link.url) })),
  );
}

/**
 * The "What's new" wall screen: the current version and its first lines, with a small NEW mark
 * until this person has opened the notes for that version.
 */
export function drawChangelogScreen(ctx: Ctx, o: RoomObject, now: number) {
  const r = screenArea(o);
  clip(ctx, r);
  if (idles(ctx, r, "changelog", now)) return;
  glass(ctx, r);
  const head = r.h * 0.14;
  const slot = boardFeed.read("changelog");
  const latest = slot.data?.[0];
  const fresh = !!latest && isUnseen(latest.version, changelogSeen.read(boardFeed.account()));
  text(ctx, "What's new", r.x + 6, r.y + 4, head, ACCENT, 700, r.w - 12 - (fresh ? 34 : 0));
  const body = { x: r.x, y: r.y + head + 8, w: r.w, h: r.h - head - 10 };
  if (stateOf(ctx, body, slot, now, GLASS_DIM, "")) return;
  if (!latest) {
    notice(ctx, body, "No releases yet", GLASS_DIM);
    return;
  }
  if (fresh) {
    const px = Math.max(6, head * 0.62);
    ctx.font = font(px, 700);
    const w = ctx.measureText("NEW").width + 8;
    ctx.fillStyle = "#e5533d";
    ctx.beginPath();
    ctx.roundRect(r.x + r.w - w - 5, r.y + 4, w, px + 4, 3);
    ctx.fill();
    text(ctx, "NEW", r.x + r.w - w / 2 - 5, r.y + 6, px, "#ffffff", 700, undefined, "center");
  }
  const titlePx = Math.min(body.h * 0.26, 14);
  const date = releaseDay(latest);
  text(ctx, latest.version, r.x + 6, body.y, titlePx, GLASS_TEXT, 700, r.w * 0.5);
  if (date) text(ctx, date, r.x + r.w - 6, body.y + titlePx * 0.3, titlePx * 0.62, GLASS_DIM, 600, r.w * 0.4, "right");
  const linePx = Math.min(titlePx * 0.62, 8);
  const lines = topLines(latest, Math.max(1, Math.floor((body.h - titlePx - 4) / (linePx * 1.35))));
  lines.forEach((line, i) => {
    const y = body.y + titlePx + 4 + i * linePx * 1.35;
    ctx.fillStyle = ACCENT;
    ctx.fillRect(r.x + 7, y + linePx * 0.38, 2, 2);
    text(ctx, line, r.x + 12, y, linePx, GLASS_DIM, 600, r.w - 18);
  });
}
