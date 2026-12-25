import { INVENTORY_ITEMS, lookFor, type LobbyRoomDef, type SeasonId } from "@plaza/contracts";
import type { DrawPerson, Scene } from "./lobby-draw";

/**
 * A debug check for blurry art: canvases that paint nothing but keep their size and their transform,
 * and write down every `drawImage` that puts a picture on more device pixels than it has. A frame of
 * a room drawn on one lists what a real screen would stretch, by who drew it (blit-audit.test.ts runs
 * it over every room and zoom).
 */

type M = { a: number; b: number; c: number; d: number; e: number; f: number };
const mul = (m: M, n: M): M => ({
  a: m.a * n.a + m.c * n.b,
  b: m.b * n.a + m.d * n.b,
  c: m.a * n.c + m.c * n.d,
  d: m.b * n.c + m.d * n.d,
  e: m.a * n.e + m.c * n.f + m.e,
  f: m.b * n.e + m.d * n.f + m.f,
});
const ONE: M = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

/** One copy that stretched its picture: how many times, from what size, and the functions that drew it. */
export type Stretch = { by: string; ratio: number; src: number; dst: number; smooth: boolean };
type Sized = { width: number; height: number };

/** How many times `drawImage(image, ...args)` stretches its source under `m`, the larger way, and both sizes. */
export function stretchOf(m: Pick<M, "a" | "b" | "c" | "d">, image: Sized, args: readonly number[]) {
  const nine = args.length >= 8;
  const [sw, sh] = nine ? [args[2]!, args[3]!] : [image.width, image.height];
  const [dw, dh] = nine ? [args[6]!, args[7]!] : args.length >= 4 ? [args[2]!, args[3]!] : [sw, sh];
  const w = Math.abs(dw) * Math.hypot(m.a, m.b);
  const h = Math.abs(dh) * Math.hypot(m.c, m.d);
  return { ratio: Math.max(w / Math.max(1, sw), h / Math.max(1, sh)), src: Math.max(sw, sh), dst: Math.max(w, h) };
}

export type AuditCanvas = HTMLCanvasElement & { audited?: (s: Stretch) => void };

/** Where a copy came from: the nearest functions of the lobby's code on the stack. */
function caller(): string {
  const lines = (new Error().stack ?? "").split("\n").slice(3);
  const names = lines
    .map((l) => /at (?:Object\.|new )?([\w$.]+) /.exec(l)?.[1] ?? "")
    .filter((n) => n && !/drawImage|guarded|Proxy/.test(n));
  return names.slice(0, 4).join(" < ");
}

const context = (canvas: AuditCanvas) => {
  let m = ONE;
  const stack: { m: M; smooth: unknown }[] = [];
  const own: Record<string, unknown> = {
    canvas,
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    save: () => void stack.push({ m, smooth: own.imageSmoothingEnabled }),
    restore: () => {
      const was = stack.pop();
      if (was) ({ m, smooth: own.imageSmoothingEnabled } = was);
    },
    setTransform: (a: number | M = 1, b = 0, c = 0, d = 1, e = 0, f = 0) =>
      void (m = typeof a === "object" ? { ...a } : { a, b, c, d, e, f }),
    resetTransform: () => void (m = ONE),
    transform: (a: number, b: number, c: number, d: number, e: number, f: number) =>
      void (m = mul(m, { a, b, c, d, e, f })),
    translate: (e: number, f: number) => void (m = mul(m, { ...ONE, e, f })),
    scale: (a: number, d: number) => void (m = mul(m, { ...ONE, a, d })),
    rotate: (r: number) =>
      void (m = mul(m, { a: Math.cos(r), b: Math.sin(r), c: -Math.sin(r), d: Math.cos(r), e: 0, f: 0 })),
    getTransform: () => ({ ...m }),
    measureText: (text: string) => ({
      width: text.length * 6,
      actualBoundingBoxAscent: 8,
      actualBoundingBoxDescent: 2,
    }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4).fill(255),
    }),
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    isPointInPath: () => false,
    isPointInStroke: () => false,
    getLineDash: () => [],
    isContextLost: () => false,
    drawImage: (image: Sized, ...args: number[]) => {
      if (!canvas.audited) return;
      const s = stretchOf(m, image, args);
      canvas.audited({ ...s, smooth: own.imageSmoothingEnabled !== false, by: caller() });
    },
  };
  const gradient = () => ({ addColorStop() {} });
  own.createLinearGradient = own.createRadialGradient = own.createConicGradient = own.createPattern = gradient;
  const nothing = () => {};
  return new Proxy(own, {
    get: (o, key: string) => (key in o ? o[key] : nothing),
  }) as unknown as CanvasRenderingContext2D;
};

export function auditCanvas(width = 1, height = 1): AuditCanvas {
  let ctx: CanvasRenderingContext2D | null = null;
  const canvas = {
    width,
    height,
    style: {},
    dataset: {},
    addEventListener() {},
    removeEventListener() {},
  } as unknown as AuditCanvas;
  canvas.getContext = (() => (ctx ??= context(canvas))) as unknown as HTMLCanvasElement["getContext"];
  return canvas;
}

/** Swaps the page's canvases for audited ones. Returns the function that puts the old ones back. */
export function fakeCanvases(): () => void {
  const g = globalThis as unknown as Record<string, unknown>;
  const was = { document: g.document, OffscreenCanvas: g.OffscreenCanvas };
  g.document = { ...(was.document as object | undefined), createElement: () => auditCanvas(), fonts: undefined };
  g.OffscreenCanvas = function (this: unknown, w: number, h: number) {
    return auditCanvas(w, h);
  };
  return () => {
    for (const [key, value] of Object.entries(was))
      if (value === undefined) delete g[key];
      else g[key] = value;
  };
}

/** A crowd for `room`: someone on every third seat, some standing about with things in their hands and pets beside them. */
export function auditPeople(room: LobbyRoomDef): DrawPerson[] {
  const seats = room.seats.filter((_, i) => i % 3 === 0).slice(0, 10);
  const items = INVENTORY_ITEMS.map((item) => item.id);
  const spots = [
    ...seats.map((seat) => ({ x: seat.x, y: seat.y, facing: seat.facing, seat: seat.id, carry: null })),
    ...items.map((carry, i) => ({
      x: 60 + ((i * 97) % (room.size.width - 120)),
      y: room.walk.minY + 30 + ((i * 53) % Math.max(1, room.walk.maxY - room.walk.minY - 40)),
      facing: (["down", "left", "right", "up"] as const)[i % 4]!,
      seat: null,
      carry,
    })),
  ];
  return spots.map(({ x, y, facing, seat, carry }, i) => {
    const sub = `audit-${i}`;
    const pos = { x, y };
    const person = {
      sub,
      name: `Person ${i}`,
      initials: "PP",
      photo: null,
      avatar: { ...lookFor(sub), pet: i % 2 ? "cat" : "none" },
      x,
      y,
      facing,
      seat,
      room: room.id,
      focus: null,
      status: null,
      carry,
      riding: null,
      following: null,
      idle: false,
      updated_at: "",
    };
    return {
      entry: { person, target: pos, bubbles: [], emotes: [], arrival: null },
      pos,
      isYou: i === 0,
      walking: seat === null && i % 5 === 0,
      facing,
    } as unknown as DrawPerson;
  });
}

/** A scene that shows all of `room` at `scale` pixels a unit. */
export const auditScene = (
  room: LobbyRoomDef,
  scale: number,
  now: number,
  season: SeasonId | null,
  people: DrawPerson[],
  art: Scene["art"],
): Scene => ({
  room,
  art,
  people,
  now,
  season,
  dpr: 1,
  doors: [],
  target: null,
  accent: "#3355cc",
  font: "sans-serif",
  reducedMotion: false,
  dtMs: 16,
  camera: { x: 0, y: 0, scale },
  view: { width: room.size.width * scale, height: room.size.height * scale },
  photos: { get: () => null } as unknown as Scene["photos"],
});
