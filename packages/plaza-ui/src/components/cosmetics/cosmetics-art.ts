let asked = false;

/**
 * The pictures borders, frames and backgrounds are drawn with (300 KB of SVG in custom properties). A stylesheet
 * the entry imports holds back the first paint, so this one comes on its own, beside it: until it is here a border
 * shows its colors without its art.
 */
export function loadCosmeticsArt() {
  if (asked || typeof window === "undefined") return;
  asked = true;
  import("./cosmetics-art.css").catch(() => (asked = false));
}
