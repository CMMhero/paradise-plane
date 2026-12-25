import { inventoryItem } from "@plaza/contracts";
import { lazy, Suspense, type ComponentProps } from "react";
import { cn } from "../../lib/utils";
import "../../components/achievements/medal.css";

/*
 * The lobby's drawing code (the figure, the pets, every gadget) is several times the size of the Collection itself. It
 * comes on its own once a picture needs it; until then the same empty box holds the picture's place, so nothing moves.
 */
const Figure = lazy(async () => ({ default: (await import("../../features/lobby/avatar-preview")).AvatarThumb }));
const Item = lazy(async () => ({ default: (await import("../../features/lobby/item-art-view")).ItemArt }));

/** `AvatarThumb`, its drawing code loaded on demand. */
export function FigureArt(props: ComponentProps<typeof Figure>) {
  const { size = 44 } = props;
  return (
    <Suspense
      fallback={<canvas aria-hidden className="aspect-square shrink-0" style={{ width: size, height: size }} />}
    >
      <Figure {...props} />
    </Suspense>
  );
}

/** `ItemArt`, its drawing code loaded on demand. */
export function GadgetArt(props: ComponentProps<typeof Item>) {
  const { id, size, className } = props;
  return (
    <Suspense
      fallback={
        <canvas
          aria-hidden
          data-item-art={inventoryItem(id)?.id ?? "unknown"}
          className={cn("pz-item inline-block shrink-0", className)}
          style={{ width: size, height: size }}
        />
      }
    >
      <Item {...props} />
    </Suspense>
  );
}
