import { useEffect, type RefObject } from "react";

/** Whether the person asked their system for less motion. Safe where `matchMedia` is missing. */
export function prefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Writes the pointer position to the card's CSS variables: tilt (`--rx/--ry`), glare (`--mx/--my`) and shine (`--px/--py`). */
export function setTilt(card: HTMLElement, px: number, py: number, opacity = 1, amount = 1) {
  const style = card.style;
  style.setProperty("--px", px.toFixed(3));
  style.setProperty("--py", py.toFixed(3));
  style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
  style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
  style.setProperty("--rx", `${((0.5 - py) * 26 * amount).toFixed(2)}deg`);
  style.setProperty("--ry", `${((px - 0.5) * 30 * amount).toFixed(2)}deg`);
  style.setProperty("--o", String(opacity));
}

/** Eases the card back to flat. */
export function resetTilt(card: HTMLElement) {
  card.classList.add("tcg-settle");
  setTilt(card, 0.5, 0.5, 0);
  setTimeout(() => card.classList.remove("tcg-settle"), 600);
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Pointer tilt and glare for one card. A card being dragged (`data-drag="1"`) keeps its own tilt.
 * Nothing is attached under reduced motion: the card stays flat and the glare stays off.
 */
export function useTilt(ref: RefObject<HTMLElement | null>, amount = 1, enabled = true) {
  useEffect(() => {
    const card = ref.current;
    if (!card || !enabled || prefersReducedMotion()) return;
    const move = (event: PointerEvent) => {
      if (card.dataset.drag === "1") return;
      const rect = card.getBoundingClientRect();
      setTilt(
        card,
        clamp01((event.clientX - rect.left) / rect.width),
        clamp01((event.clientY - rect.top) / rect.height),
        1,
        amount,
      );
    };
    const leave = () => resetTilt(card);
    card.addEventListener("pointermove", move);
    card.addEventListener("pointerleave", leave);
    return () => {
      card.removeEventListener("pointermove", move);
      card.removeEventListener("pointerleave", leave);
    };
  }, [ref, amount, enabled]);
}
