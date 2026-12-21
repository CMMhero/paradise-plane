/**
 * Keeps one broken painter from taking the frame down. Each step of a frame runs in `guarded`: an
 * exception is caught (and logged once per step in development), and the canvas state stack is
 * unwound to where the step started, so a throw between a painter's own `save()` and `restore()`
 * can never leave a clip, an alpha or a transform behind for the rest of the frame, or for every
 * frame after it (the state stack outlives the frame; only a resize clears it).
 */

type Ctx = CanvasRenderingContext2D;

/** Save depth per context, counted by `trackDepth`. */
const depths = new WeakMap<Ctx, { depth: number }>();

/** Counts `save`/`restore` on `ctx` from now on (idempotent), so a guard can unwind exactly. */
export function trackDepth(ctx: Ctx): void {
  if (depths.has(ctx) || typeof ctx.save !== "function" || typeof ctx.restore !== "function") return;
  const counter = { depth: 0 };
  depths.set(ctx, counter);
  const save = ctx.save.bind(ctx);
  const restore = ctx.restore.bind(ctx);
  ctx.save = () => {
    counter.depth += 1;
    save();
  };
  ctx.restore = () => {
    if (counter.depth > 0) counter.depth -= 1;
    restore();
  };
}

/** The current save depth of a tracked context (0 when untracked). */
export const saveDepth = (ctx: Ctx): number => depths.get(ctx)?.depth ?? 0;

/** Restores `ctx` down to `depth` saves. */
export function unwindTo(ctx: Ctx, depth: number): void {
  const counter = depths.get(ctx);
  if (!counter) return;
  // Bounded: a restore that does not count down (a fake context) must not spin.
  for (let i = 0; counter.depth > depth && i < 256; i++) ctx.restore();
}

const DEV = (() => {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
})();

const reported = new Set<string>();

/** Logs `error` once per `label` in development; silent in production. */
export function reportOnce(label: string, error: unknown): void {
  if (!DEV || reported.has(label)) return;
  reported.add(label);
  console.error(`[lobby] ${label} failed while drawing; the rest of the frame went on.`, error);
}

/** How many steps have failed since the page loaded (tests, and a hint for a bench). */
let failures = 0;
export const drawFailures = (): number => failures;

/**
 * Runs `step` between a save and a restore. Returns false when it threw; the canvas state is then
 * back where it was before the step.
 */
export function guarded(ctx: Ctx, label: string, step: () => void): boolean {
  const depth = saveDepth(ctx);
  ctx.save();
  try {
    step();
    return true;
  } catch (error) {
    failures += 1;
    reportOnce(label, error);
    return false;
  } finally {
    if (depths.has(ctx)) unwindTo(ctx, depth);
    else ctx.restore();
  }
}
