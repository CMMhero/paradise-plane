import { cardArtFile, packArtFile } from "@plaza/contracts";
import { apiUrl, DEFAULT_API_BASE } from "../../lib/api-client";

/** The pictures' widths: the full one, and the small one (`apps/server/scripts/cards-thumbs.mjs`). */
export const CARD_ART_W = 560;
export const CARD_THUMB_W = 280;

/** Under the app's API; outside a mounted PlazaApp (a story, a test) under the default base. */
function address(path: string): string {
  try {
    return apiUrl(path);
  } catch {
    return `${DEFAULT_API_BASE}${path}`;
  }
}

/**
 * Where the pre-rendered art of a card is served (no sign-in, so a plain <img> works inside Space). The address
 * carries the digest of all pictures (`cardArtFile`), because browsers keep each one for a year.
 */
export const cardArtUrl = (file: string): string => address(`/public/cards/art/${cardArtFile(file)}`);

/** The same picture at half the width, about a quarter of the bytes. */
export const cardThumbUrl = (file: string): string => address(`/public/cards/thumb/${cardArtFile(file)}`);

/** `<img>` sources that let the browser pick the small picture wherever it is sharp enough. */
export const cardArtSources = (file: string) => ({
  src: cardArtUrl(file),
  srcSet: `${cardThumbUrl(file)} ${CARD_THUMB_W}w, ${cardArtUrl(file)} ${CARD_ART_W}w`,
});

/** A pack's painted cover: 560 x 1022, or its own tighter crop at 184 x 336; null while there is none. */
export function packArtUrl(name: string, small = false): string | null {
  const file = packArtFile(name, small);
  return file && address(`/public/cards/packs/${file}`);
}
