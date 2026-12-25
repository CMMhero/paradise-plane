import { hash1 } from "./procedural";

/** Small moving bits that things to wear throw off: all from a progress and a phase, nothing kept, nothing made. */

type Ctx = CanvasRenderingContext2D;

/** Sparks out of (x, y): `k` 0 to 1, up and out by `far`, falling after, never through the floor they came from. */
export function sparks(c: Ctx, x: number, y: number, k: number, far: number, n: number, hot: string, deep: string) {
  if (k <= 0 || k >= 1) return;
  c.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.08 + 0.84 * ((i + hash1(i, 4)) / n));
    const v = far * (0.55 + hash1(i, 9) * 0.6);
    const at = (t: number) => t * (1.7 - 0.7 * t);
    const from = Math.max(0, k - 0.12);
    c.strokeStyle = i % 2 ? hot : deep;
    c.lineWidth = 1.5 * (1 - k) + 0.4;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * v * at(from), Math.min(y + 1, y + Math.sin(a) * v * at(from) + from * from * far * 0.9));
    c.lineTo(x + Math.cos(a) * v * at(k), Math.min(y + 1, y + Math.sin(a) * v * at(k) + k * k * far * 0.9));
    c.stroke();
  }
}

/** A quaver of height `s` with its head at (x, y). */
export function note(c: Ctx, x: number, y: number, s: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, s * 0.3, s * 0.22, -0.35, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = fill;
  c.lineWidth = s * 0.13;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x + s * 0.26, y);
  c.lineTo(x + s * 0.26, y - s * 0.86);
  c.quadraticCurveTo(x + s * 0.56, y - s * 0.7, x + s * 0.54, y - s * 0.4);
  c.stroke();
}

/** Notes drifting up from (x, y), `level` 0 to 1 of them showing. */
export function notes(c: Ctx, x: number, y: number, t: number, level: number, way: number, fills: readonly string[]) {
  if (level < 0.05 || !t) return;
  const base = c.globalAlpha;
  for (let i = 0; i < 3; i++) {
    const p = (t / 1_700 + i / 3) % 1;
    c.globalAlpha = base * level * Math.sin(p * Math.PI);
    note(c, x + way * p * 9 + Math.sin(p * 7 + i) * 1.8, y - p * 17, 5.4, fills[i % fills.length]!);
  }
  c.globalAlpha = base;
}
