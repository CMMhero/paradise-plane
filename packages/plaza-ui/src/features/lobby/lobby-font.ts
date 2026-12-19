/**
 * The canvas draws names, bubbles and labels in the font the person picked in Space (Profile >
 * Preferences writes `data-font` and `data-ukuran-teks` on <html>). Canvas text does not inherit
 * CSS, so the family is read from an element inside the lobby, the font is loaded before the
 * first draw that needs it, and every change on <html> reads it again.
 */

export const FALLBACK_FONT = "ui-sans-serif, system-ui, sans-serif";

/** The family an element renders with, safe to put in a canvas `font` string. */
export function fontFamilyOf(element: Element | null): string {
  if (!element) return FALLBACK_FONT;
  const family = getComputedStyle(element).fontFamily.trim();
  return family || FALLBACK_FONT;
}

/** `700 12px "Plus Jakarta Sans Variable", sans-serif`: a canvas font for `family`. */
export const canvasFont = (family: string, px: number, weight: number | "normal" = "normal") =>
  `${weight} ${Math.max(1, Math.round(px * 100) / 100)}px ${family}`;

const WATCHED = ["data-font", "data-ukuran-teks", "style", "class"];

/**
 * Calls `onFont` with the family now, again once it has loaded, and whenever Space's font
 * attributes change. Returns the stop function.
 */
export function watchFont(element: () => Element | null, onFont: (family: string) => void): () => void {
  let alive = true;
  let last = "";
  const update = () => {
    const family = fontFamilyOf(element() ?? document.body ?? document.documentElement);
    if (family !== last) {
      last = family;
      onFont(family);
    }
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (!fonts) return;
    // Drawn with a fallback until the face arrives, then drawn again in the real one.
    Promise.all([fonts.load(canvasFont(family, 16, 400)), fonts.load(canvasFont(family, 16, 700))])
      .then(() => fonts.ready)
      .then(() => {
        if (alive) onFont(family);
      })
      .catch(() => {});
  };
  update();
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: WATCHED });
  if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: ["class", "style"] });
  return () => {
    alive = false;
    observer.disconnect();
  };
}
