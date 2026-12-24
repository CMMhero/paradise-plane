/**
 * Between the look editor and the page around it: whether there are changes to lose, and how to keep
 * or drop them, so closing the panel can ask first (lobby-page.tsx). One editor is open at a time.
 */
export type LookGuard = {
  dirty: () => boolean;
  /** Saves; false when it was refused (the editor says why). */
  save: () => Promise<boolean>;
  discard: () => void;
  /** Leaves the full screen studio for the panel; false when it was not up. */
  shrink: () => boolean;
};

let guard: LookGuard | null = null;

export function guardLook(next: LookGuard): () => void {
  guard = next;
  return () => {
    if (guard === next) guard = null;
  };
}

export const lookHasUnsavedChanges = (): boolean => guard?.dirty() ?? false;
export const saveLook = (): Promise<boolean> => guard?.save() ?? Promise.resolve(true);
export const discardLook = (): void => guard?.discard();
export const leaveStudio = (): boolean => guard?.shrink() ?? false;
