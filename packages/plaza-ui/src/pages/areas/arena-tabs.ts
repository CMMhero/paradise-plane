/** Where the Arena's achievements went: the Collection's Awards bookmark (2.41.4). */
export const AWARDS_HREF = "/collection?tab=awards";

/**
 * Old Arena tabs that moved out, and where they land now. `?tab=badges` was the Achievements tab until 2.41.4;
 * `?tab=achievements` is what a hand-typed or shared link would guess.
 */
const MOVED_TABS: Record<string, string> = { badges: AWARDS_HREF, achievements: AWARDS_HREF };

/** The new address for an Arena `?tab=` that no longer lives on the Arena, or null to stay. */
export const arenaRedirect = (tab: string | null): string | null => (tab ? (MOVED_TABS[tab] ?? null) : null);
