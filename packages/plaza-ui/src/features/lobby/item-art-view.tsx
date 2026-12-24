import { inventoryItem } from "@plaza/contracts";
import { Package } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import "../../components/achievements/medal.css";
import { requestThumb } from "./avatar-thumbs";
import { paintItemFitted } from "./item-fit";

/** Small art on a phone is worth its full pixel ratio; past three nobody sees it. */
const pixelRatio = () => (typeof window === "undefined" ? 1 : Math.min(3, window.devicePixelRatio || 1));

/**
 * A lobby item (contracts lobby-inventory.ts) as the real thing: the art a figure holds in the room
 * (`paintItem`), wherever the item is shown outside it. It is painted once per item, size and pixel ratio into
 * the shared thumbnail cache (avatar-thumbs.ts: bounded, in idle time), and only once it scrolls into view.
 * An id this build does not know gets a plain parcel. `idle` lets it float gently (the detail view only; still
 * under reduced motion). Decorative: the item's name stands beside it.
 */
export function ItemArt({
  id,
  size,
  idle = false,
  className,
}: {
  id: string;
  /** CSS pixels, square. */
  size: number;
  idle?: boolean;
  className?: string;
}) {
  const item = inventoryItem(id);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Without IntersectionObserver (old browsers, tests) every tile counts as seen at once.
  const [seen, setSeen] = useState(() => typeof IntersectionObserver !== "function");
  const px = Math.round(size * pixelRatio());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || seen) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setSeen(true);
        io.disconnect();
      },
      { rootMargin: "120px" },
    );
    io.observe(canvas);
    return () => io.disconnect();
  }, [seen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !seen || !item) return;
    return requestThumb(
      `item|${item.id}|${px}`,
      px,
      (ctx, side) => paintItemFitted(ctx, item, side),
      (image) => {
        const ctx = image ? canvas.getContext("2d") : null;
        if (!ctx || !image) return;
        canvas.width = px;
        canvas.height = px;
        ctx.drawImage(image, 0, 0);
      },
    );
  }, [item, px, seen]);

  if (!item)
    return (
      <span
        aria-hidden
        data-item-art="unknown"
        className={cn("inline-grid shrink-0 place-items-center text-secondary", className)}
        style={{ width: size, height: size }}
      >
        <Package style={{ width: size * 0.7, height: size * 0.7 }} strokeWidth={1.75} />
      </span>
    );
  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-item-art={item.id}
      className={cn("pz-item inline-block shrink-0", idle && "pz-item-idle", className)}
      style={{ width: size, height: size }}
    />
  );
}
