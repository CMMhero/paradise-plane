import { AVATAR_RADIUS, type LobbyAvatar, type LobbyPet } from "@plaza/contracts";
import { useEffect, useLayoutEffect, useRef } from "react";
import { drawCompanion, restX, type Companion } from "./figure-pets";
import { FALLBACK_FONT, watchFont } from "./lobby-font";

/** What the preview's owner is up to: the pet follows suit. */
export type PetMode = "walk" | "sit" | "nap";

/** The tall ones, in room units with a hat on: they are shown a little smaller, so their heads stay in the frame. */
const TALL: Partial<Record<LobbyPet, number>> = {
  giraffe: 32,
  pipo: 31,
  flo: 31,
  flavo: 31,
  "ondel-ondel": 28,
  flamingo: 27,
  deer: 28,
  garuda: 26,
  astronaut: 26,
  alpaca: 30,
  puffin: 26,
};
const FITS = 23;

/** A person of its own for the preview's pet state, never a real seed. */
const PREVIEW_SEED = 424_243;

const companionOf = (a: LobbyAvatar, over: Partial<Companion>): Companion => ({
  pet: a.pet === "none" ? "cat" : a.pet,
  side: 1,
  t: 0,
  now: 0,
  seed: 0,
  stride: 0,
  seated: false,
  reducedMotion: true,
  coat: a.pet_coat,
  tint: a.pet_tint,
  extra: a.pet_extra,
  size: a.pet_size,
  ...over,
});

/** One still of the companion alone, for the pickers' tiles, always at its usual size. */
export function paintPetThumb(ctx: CanvasRenderingContext2D, a: LobbyAvatar) {
  if (a.pet === "none") return;
  ctx.translate(-restX(1, 0), 0);
  drawCompanion(ctx, companionOf(a, { size: "normal" }));
}

/**
 * The companion large and alive, as the room draws it: trotting on the spot, sitting about (it looks
 * round, sniffs, scratches, stretches) or asleep. A moving floor shows the walk.
 */
export function PetPreview({
  avatar,
  mode,
  height = 128,
  asked = false,
}: {
  avatar: LobbyAvatar;
  mode: PetMode;
  height?: number | "100%";
  /** Moves under reduced motion too: the person pressed Play. */
  asked?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ avatar, mode, asked });
  useLayoutEffect(() => {
    live.current = { avatar, mode, asked };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let font = FALLBACK_FONT;
    const stopFont = watchFont(
      () => canvas,
      (family) => {
        font = family;
      },
    );
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let last = 0;
    let stride = 0;
    let floor = 0;
    // The state naps after the owner has sat a while: this clock hurries it along.
    let clock = Date.now();
    const frame = (at: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(50, at - last) : 16;
      last = at;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const { avatar: look, mode: now } = live.current;
      const still = motion.matches && !live.current.asked;
      clock += dt;
      stride += ((now === "walk" && !still ? 1 : 0) - stride) * (1 - Math.exp(-dt / 90));
      if (stride < 0.002) stride = 0;
      floor = (floor + stride * dt * 0.05) % 14;
      const k = (h / (AVATAR_RADIUS * 1.88)) * Math.min(1, FITS / (TALL[live.current.avatar.pet] ?? FITS));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.setTransform(k, 0, 0, k, w / 2, h * 0.72 - AVATAR_RADIUS * 0.92 * k);
      // Marks on the floor slide by as it walks.
      ctx.fillStyle = "rgba(120,130,150,0.28)";
      const half = w / 2 / k;
      for (let x = -half - 14 - floor; x < half; x += 14) {
        ctx.beginPath();
        ctx.roundRect(x, AVATAR_RADIUS * 0.92 + 3, 5, 1, 0.5);
        ctx.fill();
      }
      if (look.pet === "none") return;
      ctx.translate(-restX(1, stride), 0);
      const c = companionOf(look, {
        t: still ? 0 : clock,
        now: clock,
        seed: PREVIEW_SEED,
        stride,
        seated: now === "nap",
        reducedMotion: still,
        name: look.pet_name,
        font,
      });
      drawCompanion(ctx, c);
    };
    raf = requestAnimationFrame(frame);
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      stopFont();
    };
  }, [height]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Preview of your pet"
      className="block w-full rounded-xl bg-layer-2"
      style={{ height }}
    />
  );
}
