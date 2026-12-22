import { planeInto, type PlaneFlight } from "@plaza/contracts";
import type { Sky } from "./sky";

/**
 * The plane's two looks (the schedule is `planeInto` in contracts, lobby-plane.ts):
 *
 * - through a window: a tiny silhouette with a faint contrail crossing the glass, or at night two
 *   blinking lights; `drawPlaneInGlass` runs inside `drawWindowSky`'s clip, live every frame, so the
 *   cached room layer is never repainted. A plane is far away, so every window shows the same crossing
 *   at the same moment.
 * - outdoors: no plane, only its shadow gliding over the ground (`drawPlaneShadow`), cast away from
 *   the sun and gone at night or under heavy cloud.
 *
 * Both draw nothing while no flight is on (nearly always), allocate nothing, and draw nothing under
 * reduced motion. Hot path: one reused `PlaneFlight`, memoised per frame time.
 */

type Ctx = CanvasRenderingContext2D;

const flight: PlaneFlight = {
  active: false,
  slot: 0,
  startMs: 0,
  progress: 0,
  heading: 0,
  dir: 1,
  lane: 0,
  altitude: 0,
};
let lastMs = Number.NaN;

/** The flight at `now`, one shared object (do not keep it); computed once per distinct `now`. */
export function currentFlight(now: number): PlaneFlight {
  if (now !== lastMs) {
    lastMs = now;
    planeInto(flight, now);
  }
  return flight;
}

/** Cloud cover at which the plane is lost from the windows and the shadow, 0 to 1. */
export const PLANE_HIDDEN_CLOUD = 0.85;

/** How visible the plane is through glass or on the ground under `cloud`: 1 clear, 0 from `PLANE_HIDDEN_CLOUD` up. */
export const cloudVisibility = (cloud: number): number =>
  cloud <= 0.4 ? 1 : cloud >= PLANE_HIDDEN_CLOUD ? 0 : 1 - (cloud - 0.4) / (PLANE_HIDDEN_CLOUD - 0.4);

/** The least sun strength that casts the shadow, and where it reaches full darkness. */
export const SHADOW_MIN_SUN = 0.3;
export const SHADOW_FULL_SUN = 0.6;
/** Darkest the shadow gets (alpha). */
export const SHADOW_ALPHA = 0.2;

/** The shadow's alpha under `sunStrength` (`Sky.sunStrength`, already dimmed by cloud): 0 at night and under heavy overcast. */
export function shadowAlpha(sunStrength: number): number {
  if (sunStrength <= SHADOW_MIN_SUN) return 0;
  return SHADOW_ALPHA * Math.min(1, (sunStrength - SHADOW_MIN_SUN) / (SHADOW_FULL_SUN - SHADOW_MIN_SUN));
}

/**
 * Where the plane is on the ground, in room units: the middle of a track at the flight's heading,
 * shifted sideways by its lane, running from outside one edge of a `width` x `height` room to
 * outside the other. Writes into `out` (no allocation).
 */
export function groundTrack(
  out: { x: number; y: number },
  f: PlaneFlight,
  width: number,
  height: number,
): { x: number; y: number } {
  const dx = Math.cos(f.heading);
  const dy = Math.sin(f.heading);
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2 + 140;
  const side = f.lane * Math.min(width, height) * 0.3;
  const along = (f.progress - 0.5) * 2 * half;
  out.x = width / 2 - dy * side + dx * along;
  out.y = height / 2 + dx * side + dy * along;
  return out;
}

const track = { x: 0, y: 0 };

/** The plane's outline, nose towards +x, wings along y: fuselage, swept wings, tailplane. One path, `s` times life size. */
function planePath(ctx: Ctx, s: number) {
  ctx.beginPath();
  ctx.moveTo(26 * s, 0);
  ctx.bezierCurveTo(22 * s, -3.4 * s, -20 * s, -3 * s, -27 * s, -1.2 * s);
  ctx.lineTo(-33 * s, -9 * s);
  ctx.lineTo(-37 * s, -9 * s);
  ctx.lineTo(-33 * s, 0);
  ctx.lineTo(-37 * s, 9 * s);
  ctx.lineTo(-33 * s, 9 * s);
  ctx.lineTo(-27 * s, 1.2 * s);
  ctx.bezierCurveTo(-20 * s, 3 * s, 22 * s, 3.4 * s, 26 * s, 0);
  // The wings, swept back from the middle of the fuselage.
  ctx.moveTo(8 * s, -2 * s);
  ctx.lineTo(-10 * s, -27 * s);
  ctx.lineTo(-16 * s, -27 * s);
  ctx.lineTo(-7 * s, -2 * s);
  ctx.moveTo(8 * s, 2 * s);
  ctx.lineTo(-10 * s, 27 * s);
  ctx.lineTo(-16 * s, 27 * s);
  ctx.lineTo(-7 * s, 2 * s);
  ctx.closePath();
}

/**
 * The plane's shadow on the ground of an outdoor room: soft and low-contrast, a touch stretched,
 * thrown away from the sun. Call before the people. Nothing when no flight is on, the sun is too
 * weak (night, heavy cloud) or `still` (reduced motion).
 */
export function drawPlaneShadow(ctx: Ctx, width: number, height: number, sky: Sky, now: number, still: boolean) {
  if (still) return;
  const f = currentFlight(now);
  if (!f.active) return;
  const alpha = shadowAlpha(sky.sunStrength);
  if (alpha <= 0) return;
  groundTrack(track, f, width, height);
  const length = 0.9 + 0.5 * Math.min(1.5, sky.shadowLength);
  // The shadow falls away from the sun, further when the sun is low.
  const cast = 28 * Math.min(1.5, sky.shadowLength);
  ctx.save();
  ctx.translate(track.x + sky.sunDir.x * cast, track.y + cast * 0.6);
  ctx.rotate(f.heading);
  ctx.scale(length, 1);
  ctx.fillStyle = `rgba(10,22,12,${alpha * 0.4})`;
  planePath(ctx, 1.22);
  ctx.fill();
  ctx.fillStyle = `rgba(10,22,12,${alpha})`;
  planePath(ctx, 1);
  ctx.fill();
  ctx.restore();
}

/**
 * The plane crossing one window's glass `g` (call inside the glass clip, after the sky and clouds,
 * before the skyline). By day a dark silhouette with a pale contrail; at dusk it fades into two
 * lights, a red beacon and a white strobe, which are all there is at night. Faint under cloud and
 * gone in a storm. Nothing when no flight is on or `still`.
 */
export function drawPlaneInGlass(
  ctx: Ctx,
  g: { x: number; y: number; w: number; h: number },
  sky: Sky,
  now: number,
  still: boolean,
) {
  if (still) return;
  const f = currentFlight(now);
  if (!f.active) return;
  const seen = cloudVisibility(sky.cloud);
  if (seen <= 0) return;
  const reach = g.w + 24;
  const along = f.progress * reach - 12;
  const x = f.dir > 0 ? g.x + along : g.x + g.w - along;
  const y = g.y + 3 + f.altitude * g.h * 0.55 + Math.sin(f.heading) * (f.progress - 0.5) * 5;
  const lights = Math.min(1, sky.night * 2);
  const body = seen * (1 - lights);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(f.dir, 1);
  if (body > 0.02) {
    // The contrail: three fading strokes behind it, only as long as the flight has run.
    const tail = Math.min(18, f.progress * reach);
    ctx.lineCap = "round";
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = `rgba(255,255,255,${(0.34 - i * 0.1) * body})`;
      ctx.beginPath();
      ctx.moveTo(-3 - (tail * i) / 3, 0.2);
      ctx.lineTo(-3 - (tail * (i + 1)) / 3, 0.2);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(52,62,82,${0.82 * body})`;
    // Seen from far below: wings across, nose along the way it flies.
    planePathSmall(ctx);
    ctx.fill();
  }
  if (lights > 0.02) {
    const beacon = Math.floor(now / 600) % 2 === 0 ? 1 : 0.25;
    const strobe = now % 1500 < 90 || (now % 1500 > 220 && now % 1500 < 300) ? 1 : 0;
    ctx.fillStyle = `rgba(255,70,60,${0.9 * beacon * lights * seen})`;
    ctx.fillRect(-0.6, -0.6, 1.2, 1.2);
    ctx.fillStyle = `rgba(255,255,255,${0.95 * strobe * lights * seen})`;
    ctx.fillRect(-1.2, -3.4, 1, 1);
    ctx.fillRect(-1.2, 2.4, 1, 1);
  }
  ctx.restore();
}

/** The same outline at window size (about 6 px nose to tail). */
function planePathSmall(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(3.2, 0);
  ctx.lineTo(1.6, -0.55);
  ctx.lineTo(-0.2, -3.1);
  ctx.lineTo(-1.3, -3.1);
  ctx.lineTo(-0.6, -0.55);
  ctx.lineTo(-2.7, -0.5);
  ctx.lineTo(-3.4, -1.6);
  ctx.lineTo(-4, -1.6);
  ctx.lineTo(-3.7, 0);
  ctx.lineTo(-4, 1.6);
  ctx.lineTo(-3.4, 1.6);
  ctx.lineTo(-2.7, 0.5);
  ctx.lineTo(-0.6, 0.55);
  ctx.lineTo(-1.3, 3.1);
  ctx.lineTo(-0.2, 3.1);
  ctx.lineTo(1.6, 0.55);
  ctx.closePath();
}
