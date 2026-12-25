import { nextPrayer, PRAYER_TIMES, prayerClock, QIBLA_BEARING_JAKARTA, type RoomObject } from "@plaza/contracts";
import { canvasFont, FALLBACK_FONT } from "./lobby-font";
import { sinceTouch } from "./touch";
import { onCanvas } from "./wardrobe";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";
import { over, playFrame, say } from "./world-play";

/**
 * What the musholla's objects do (v2.36): the live text on the mihrab's Kiblat plaque and the
 * jadwal sholat board, the drip at the wudhu taps, and what E says at each. All of it is local
 * and quiet: no sound, nothing sent. The room's contents are in contracts `lobby-musholla.ts`, the
 * still art in `room-art-musholla.ts`.
 */

type Draw = NonNullable<ObjectHandler["draw"]>;

const visible = (ctx: CanvasRenderingContext2D, o: Pick<RoomObject, "x" | "y" | "w" | "h">) =>
  typeof ctx.getTransform !== "function" || onCanvas(ctx.getTransform(), o, ctx.canvas);

const font = (px: number, weight: number) => canvasFont(playFrame()?.font ?? FALLBACK_FONT, px, weight);

/** Minutes past midnight on the viewer's own clock (the office keeps Indonesian time). */
export const minutesOfDay = (now: number): number => {
  const date = new Date(now);
  return date.getHours() * 60 + date.getMinutes();
};

/** "Ashar 15.15", the next prayer after `now`. */
export const nextPrayerLine = (now: number): string => {
  const prayer = nextPrayer(minutesOfDay(now));
  return `${prayer.name} ${prayerClock(prayer.minutes)}`;
};

const drawKiblat: Draw = (ctx, o) => {
  if (!visible(ctx, o)) return;
  const cx = o.x + o.w / 2;
  ctx.font = font(7.5, 800);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f3dd9a";
  ctx.fillText("KIBLAT ↑", cx, o.y + 8.2);
};

const drawPrayerTimes: Draw = (ctx, o, now) => {
  if (!visible(ctx, o)) return;
  const next = nextPrayer(minutesOfDay(now));
  ctx.textBaseline = "middle";
  ctx.font = font(5.4, 800);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f3dd9a";
  ctx.fillText("PRAYER TIMES", o.x + o.w / 2, o.y + 10);
  ctx.font = font(5.2, 700);
  PRAYER_TIMES.forEach((prayer, i) => {
    const y = o.y + 24 + i * 8.6;
    ctx.fillStyle = prayer.id === next.id ? "#ffe9a0" : "#e9f1e3";
    ctx.textAlign = "left";
    ctx.fillText(prayer.name, o.x + 9, y);
    ctx.textAlign = "right";
    ctx.fillText(prayerClock(prayer.minutes), o.x + o.w - 9, y);
  });
  ctx.font = font(3.6, 600);
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(233,241,227,0.7)";
  ctx.fillText("approximate, Jakarta", o.x + o.w / 2, o.y + o.h - 6.5);
};

/** The taps' x on the wall, from the art (room-art-musholla.ts). */
const TAPS = [850, 920, 990] as const;
/** When the water runs during a wudhu, ms from its start (touch.ts `prop:wudhu`). */
const RUNNING = [
  [350, 1_900],
  [3_600, 4_200],
  [5_700, 6_200],
] as const;

/** A drop leaves each tap in turn and falls into the trough, three steps in the cycle. Still under reduced motion. */
const drawDrips: Draw = (ctx, o, now) => {
  if (!visible(ctx, o)) return;
  const fall = o.h - 24 - 18;
  // Someone taking wudhu at the middle tap: it runs while their hands are under it.
  const ms = sinceTouch(o.id, now);
  if (RUNNING.some(([from, to]) => ms > from && ms < to)) {
    const w = 1.8 + Math.sin(now / 60) * 0.25;
    ctx.fillStyle = "rgba(120,190,235,0.9)";
    ctx.fillRect(TAPS[1] + 1 - w / 2, o.y + 17, w, fall);
    ctx.beginPath();
    ctx.ellipse(TAPS[1] + 1, o.y + 17 + fall, 4 + Math.sin(now / 90), 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (playFrame()?.reducedMotion) return;
  ctx.fillStyle = "rgba(120,190,235,0.9)";
  TAPS.forEach((x, i) => {
    const t = (((now / 1700 + i / 3) % 1) + 1) % 1;
    if (t > 0.6) return;
    const y = o.y + 17 + (t / 0.6) * fall;
    ctx.beginPath();
    ctx.ellipse(x + 1, y, 1, 1.7, 0, 0, Math.PI * 2);
    ctx.fill();
  });
};

export function mushollaHandlers() {
  return {
    "prop:kiblat": {
      verb: () => "Check the Kiblat",
      run: ({ object }) =>
        say(
          `🧭 The rows face this wall: the Kiblat, about ${QIBLA_BEARING_JAKARTA}° (west-north-west) from Jakarta.`,
          over(object),
          4_200,
        ),
      draw: drawKiblat,
    },
    "prop:quranshelf": {
      verb: () => "Look at the shelf",
      run: ({ object }) =>
        say("📖 Qur'an, mukena and peci are on the shelf. Please keep your voice low.", over(object), 4_000),
    },
    "prop:prayertimes": {
      verb: () => "Read the jadwal sholat",
      run: ({ object }) => say(`🕒 Next: ${nextPrayerLine(Date.now())} (approximate, Jakarta)`, over(object), 4_000),
      draw: drawPrayerTimes,
    },
    "prop:wudhu": {
      verb: () => "Take wudhu",
      run: ({ object }) => say("💧 Bismillah. Wudhu done.", over(object), 3_000),
      draw: drawDrips,
    },
  } satisfies Record<string, ObjectHandler>;
}

/** Plugs the musholla's handlers in through `register` (no run-time import of the registry). */
export function registerMushollaHandlers(register: typeof registerObjectHandler): () => void {
  const offs = Object.entries(mushollaHandlers()).map(([key, handler]) =>
    register(key as Parameters<typeof registerObjectHandler>[0], handler),
  );
  return () => offs.forEach((off) => off());
}
