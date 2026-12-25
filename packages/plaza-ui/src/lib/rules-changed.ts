/**
 * Whether a level or packs moved because the rules did (`rules_since`), and not because of something the person just did. True once per
 * browser and `key`, and it notes the change, so the usual toast stays away and the one summary message does the telling.
 */
export function rulesJustChanged(since: string | null | undefined, key: string): boolean {
  if (!since) return false;
  try {
    const seen = window.localStorage.getItem(key) === since;
    if (!seen) window.localStorage.setItem(key, since);
    return !seen;
  } catch {
    return false;
  }
}
