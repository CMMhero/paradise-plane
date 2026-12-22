import { useEffect, useRef } from "react";
import { composeScene, type Scene } from "./scene";
import { planLayout } from "./layout";

/** The live "camera" preview: the same composition the saved photo uses, at a third of the size, ~15 fps. */
export function BoothPreview({ scene, width = 320 }: { scene: () => Scene | null; width?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx) return;
    let raf = 0;
    let last = 0;
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (t - last < 66 || document.hidden) return;
      last = t;
      const current = scene();
      if (!current) return;
      const plan = planLayout(current.config.layout, current.config.frame);
      const k = width / plan.width;
      const h = Math.round(plan.height * k);
      if (canvas.width !== width || canvas.height !== h) {
        canvas.width = width;
        canvas.height = h;
      }
      composeScene(ctx, current, Date.now(), k);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [scene, width]);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="Live preview of the photo"
      className="h-auto max-h-[38dvh] w-auto max-w-full rounded-md bg-layer-2 shadow-overlay-100 [@media(max-height:500px)]:max-h-[70dvh]"
    />
  );
}
