import type { Movement } from "@plaza/contracts";
import { movementText } from "../api";
import { cn } from "../../../lib/utils";

/** The arrow is never the only cue: the glyph carries the number and a screen reader gets a sentence. */
export function MovementBadge({ movement, className }: { movement: Movement; className?: string }) {
  const { glyph, spoken } = movementText(movement);
  return (
    <span
      className={cn(
        "inline-flex min-w-10 justify-end text-12 font-medium tabular-nums",
        movement.direction === "up" && "text-accent-primary",
        movement.direction === "down" && "text-danger-primary",
        (movement.direction === "same" || movement.direction === "new") && "text-secondary",
        className,
      )}
    >
      <span aria-hidden>{glyph}</span>
      <span className="sr-only">{spoken}</span>
    </span>
  );
}
