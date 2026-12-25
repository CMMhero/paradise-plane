/** Which guides this browser has shown, so each opens by itself only once. */
const KEY = "plaza-how-to";
/** Private windows cannot store: once per visit then. */
const visit = new Set<string>();

const idOf = (game: string, edition = 0) => (edition ? `${game}@${edition}` : game);

function stored(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export const seenGuide = (game: string, edition?: number): boolean =>
  visit.has(idOf(game, edition)) || stored().includes(idOf(game, edition));

export function sawGuide(game: string, edition?: number): void {
  const id = idOf(game, edition);
  visit.add(id);
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...stored(), id])]));
  } catch {
    // Kept for the visit only.
  }
}
