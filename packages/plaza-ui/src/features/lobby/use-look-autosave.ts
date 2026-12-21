import { type EquippedStyles, type LobbyAvatar } from "@plaza/contracts";
import { CollectionApiError, fetchCollectionMe, putAutosave } from "../../lib/collection-api";
import { ApiError } from "../common";

/*
 * The shared autosave plumbing for the avatar customiser and the mirrors: how long a pick waits,
 * the "Autosaved last look" slot (`PUT /api/collection/presets/autosave`) and how a refusal reads.
 * The slot is written once per editing session, right before the first change is saved, holding the
 * look as it was before. Undo in the customiser puts that look back.
 */

/** A pick is saved this long after the last one, so a run of taps is one request. */
export const AUTOSAVE_MS = 600;

/** The three styles a preset and the autosave slot carry. */
export type StyleTriple = Pick<EquippedStyles, "border" | "name_style" | "card_style">;
export const styleTriple = (styles: StyleTriple): StyleTriple => ({
  border: styles.border,
  name_style: styles.name_style,
  card_style: styles.card_style,
});

/** How long a mirror session counts as one (the customiser opts out: one open panel is one session). */
const SESSION_MS = 5 * 60_000;
let stashedAt = Number.NEGATIVE_INFINITY;

/** A new editing session starts: the next save writes the slot again. */
export const resetStash = () => {
  stashedAt = Number.NEGATIVE_INFINITY;
};
/** The slot already holds what Undo should restore (it was just read from there). */
export const markStashed = () => {
  stashedAt = Date.now();
};

/**
 * Writes `look` (the one about to be replaced) to the autosave slot unless this session already
 * did. Resolves true when it wrote. A failed write never blocks the save: the slot just stays old.
 * `styles` default to what the person wears now.
 */
export async function stashLastLook(
  look: LobbyAvatar,
  styles?: StyleTriple,
  windowMs: number = SESSION_MS,
): Promise<boolean> {
  const now = Date.now();
  if (now - stashedAt < windowMs) return false;
  stashedAt = now;
  try {
    const worn = styles ?? styleTriple((await fetchCollectionMe()).equipped);
    await putAutosave({ look, ...worn });
    return true;
  } catch {
    stashedAt = Number.NEGATIVE_INFINITY;
    return false;
  }
}

/** Why a save was refused, in words the person can act on. */
export function refusalText(err: unknown): string {
  if (err instanceof CollectionApiError) {
    const message = (err.body as { message?: unknown } | null)?.message;
    if (typeof message === "string" && message !== "") return message;
    if (err.code === "locked") return "One of those styles is locked, so it went back to what you wore.";
  }
  if (err instanceof ApiError && err.status === 403)
    return "A part of that look is locked, so it went back to your last saved look.";
  return "That did not save, so it went back to your last saved look.";
}
