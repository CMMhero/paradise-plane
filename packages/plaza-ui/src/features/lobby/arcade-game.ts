/**
 * Pipa Dash, the lounge arcade game: an endless runner. You are an elbow pipe running along the floor;
 * valves slide in and you jump them. Pure state and rules here (no DOM, no clock), so they are tested;
 * the panel draws and feeds the keys.
 */

export const GAME_W = 480;
export const GAME_H = 200;
export const GROUND = 156;
export const PLAYER = { x: 56, w: 22, h: 26 } as const;
const GRAVITY = 2000;
/** The jump launches at this speed (px/s up): about 100px high, a bit over half a second in the air. */
const JUMP_V = 640;
const START_SPEED = 230;
const MAX_SPEED = 520;
const ACCEL = 9;

export type Obstacle = { x: number; w: number; h: number };
export type Game = {
  /** Feet height above the ground, px (0 = standing). */
  lift: number;
  vy: number;
  obstacles: Obstacle[];
  speed: number;
  /** Distance run, px. */
  dist: number;
  untilSpawn: number;
  over: boolean;
};

export type Rng = () => number;

export const newGame = (rng: Rng): Game => ({
  lift: 0,
  vy: 0,
  obstacles: [],
  speed: START_SPEED,
  dist: 0,
  untilSpawn: 0.9 + rng() * 0.6,
  over: false,
});

export const scoreOf = (game: Game) => Math.floor(game.dist / 10);
export const standing = (game: Game) => game.lift === 0 && game.vy === 0;

/** Starts a jump when standing on the floor. Returns whether it did. */
export function jump(game: Game): boolean {
  if (game.over || !standing(game)) return false;
  game.vy = JUMP_V;
  return true;
}

const hits = (game: Game): boolean =>
  game.obstacles.some((o) => {
    const overlapX = o.x + 3 < PLAYER.x + PLAYER.w - 3 && o.x + o.w - 3 > PLAYER.x + 3;
    // The feet are `lift` above the floor; the valve is `h` tall from the floor.
    return overlapX && game.lift < o.h - 3;
  });

/** Advances `dt` seconds (clamped, so a stalled tab cannot teleport you through a valve). */
export function step(game: Game, dtRaw: number, rng: Rng): void {
  if (game.over) return;
  const dt = Math.min(dtRaw, 1 / 20);
  game.speed = Math.min(MAX_SPEED, game.speed + ACCEL * dt);
  game.dist += game.speed * dt;
  if (game.lift > 0 || game.vy > 0) {
    game.vy -= GRAVITY * dt;
    game.lift = Math.max(0, game.lift + game.vy * dt);
    if (game.lift === 0) game.vy = 0;
  }
  for (const o of game.obstacles) o.x -= game.speed * dt;
  game.obstacles = game.obstacles.filter((o) => o.x + o.w > -4);
  game.untilSpawn -= dt;
  if (game.untilSpawn <= 0) {
    game.obstacles.push({ x: GAME_W + 4, w: 16 + Math.floor(rng() * 12), h: 20 + Math.floor(rng() * 20) });
    // Closer together as it speeds up, never closer than a jump can clear.
    const minGap = 0.75 + (START_SPEED / game.speed) * 0.25;
    game.untilSpawn = minGap + rng() * 0.9;
  }
  if (hits(game)) game.over = true;
}
