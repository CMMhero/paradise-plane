import { apiUrl, DEFAULT_API_BASE } from "../../lib/api-client";

/** Where the pre-rendered art of a card is served: `${apiBase}/public/cards/art/<file>` (no sign-in, so a plain <img> works inside Space). */
export function cardArtUrl(file: string): string {
  const path = `/public/cards/art/${encodeURIComponent(file)}`;
  try {
    return apiUrl(path);
  } catch {
    // Outside a mounted PlazaApp (a story, a test): the default base.
    return `${DEFAULT_API_BASE}${path}`;
  }
}
