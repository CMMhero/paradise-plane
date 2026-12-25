import { useEffect } from "react";

let asked = false;

/**
 * The pictures borders, frames and backgrounds are drawn with (300 KB of SVG in custom properties), fetched when
 * the first one shows: with the entry's own styles they held back every page's first paint. Until they are here
 * a border shows its colors without its art.
 */
export function useCosmeticsArt(worn: boolean) {
  useEffect(() => {
    if (!worn || asked) return;
    asked = true;
    import("./cosmetics-art.css").catch(() => (asked = false));
  }, [worn]);
}
