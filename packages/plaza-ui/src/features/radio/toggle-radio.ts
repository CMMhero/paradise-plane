import { radioPlayer } from "./radio-player";

/**
 * Pauses or resumes the radio from outside Plaza (the host's command palette): the same toggle as
 * the media keys. Returns false when there is no room to toggle (nothing joined and nothing to
 * resume), so the host can open the Radio page to pick one instead.
 */
export function toggleRadio(): boolean {
  const state = radioPlayer.snapshot();
  if (state.station === null && state.resume === null) return false;
  radioPlayer.toggle();
  return true;
}
