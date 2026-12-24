type Particle = { x: number; y: number; vx: number; vy: number; life: number; r: number; c: string };

/** Confetti for rare pulls on a 2D canvas, ported from the preview. `burst` does nothing under reduced motion. */
export function createParticles(canvas: HTMLCanvasElement, reducedMotion: boolean) {
  const context = canvas.getContext?.("2d") ?? null;
  const dpr = () => globalThis.devicePixelRatio || 1;
  let parts: Particle[] = [];
  let frame = 0;

  const size = () => {
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr();
    canvas.height = rect.height * dpr();
  };

  const tick = () => {
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    parts = parts.filter((p) => p.life > 0);
    for (const p of parts) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.12 * dpr();
      p.vx *= 0.985;
      p.life -= 0.012;
      context.globalAlpha = Math.max(0, p.life);
      context.fillStyle = p.c;
      context.beginPath();
      context.arc(p.x, p.y, p.r, 0, 7);
      context.fill();
    }
    if (parts.length) frame = requestAnimationFrame(tick);
    else {
      frame = 0;
      context.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  return {
    /** Out of `from`'s middle, or the middle of the stage. */
    burst(color: string | readonly string[], count = 90, power = 1, from?: Element | null) {
      if (!context || reducedMotion) return;
      size();
      let cx = canvas.width / 2;
      let cy = canvas.height * 0.46;
      if (from) {
        const [stage, box] = [canvas.getBoundingClientRect(), from.getBoundingClientRect()];
        cx = (box.left + box.width / 2 - stage.left) * dpr();
        cy = (box.top + box.height / 2 - stage.top) * dpr();
      }
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (2 + Math.random() * 7) * power * dpr();
        parts.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2,
          life: 1,
          r: (1.5 + Math.random() * 3) * dpr(),
          c: typeof color === "string" ? color : color[i % color.length]!,
        });
      }
      if (!frame) frame = requestAnimationFrame(tick);
    },
    stop() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      parts = [];
    },
  };
}
