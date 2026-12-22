import { sendPlay } from "./world-play";

/** The keyboard's notes, key map and emote throttle (see panel-piano.tsx). */

export type PianoKey = { note: string; key: string; freq: number; sharp: boolean };

export const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
/** Computer keys by semitone from C4: white keys on the home row, sharps above it. */
export const KEY_BY_SEMITONE: Record<number, string> = {
  0: "a",
  1: "w",
  2: "s",
  3: "e",
  4: "d",
  5: "f",
  6: "t",
  7: "g",
  8: "y",
  9: "h",
  10: "u",
  11: "j",
  12: "k",
  13: "o",
  14: "l",
  15: "p",
  16: ";",
  17: "'",
  18: "[",
  19: "enter",
  20: "]",
  // A5 and B5 have no key of their own; tap them, or move the octave.
  21: "",
  22: "\\",
  23: "",
};

/** How far the octave buttons and Z / X can shift the keyboard. */
export const MAX_OCTAVE_SHIFT = 2;
export const clampOctave = (octave: number): number => Math.max(-MAX_OCTAVE_SHIFT, Math.min(MAX_OCTAVE_SHIFT, octave));
/** The pitch of `piano` with the keyboard moved `octave` octaves. */
export const shiftedFreq = (piano: PianoKey, octave: number): number => piano.freq * 2 ** octave;
/** The note name of `piano` with the keyboard moved `octave` octaves ("C4" becomes "C5" at +1). */
export const shiftedNote = (piano: PianoKey, octave: number): string =>
  piano.note.replace(/\d+$/, (n) => String(Number(n) + octave));
/** What a key shows on the keyboard. */
export const keyLabel = (piano: PianoKey): string => (piano.key === "enter" ? "↵" : piano.key.toUpperCase());

export const freqOf = (semitone: number): number => 261.6256 * 2 ** (semitone / 12);

/** C4 up to B5, two octaves, in pitch order. */
export const PIANO_KEYS: readonly PianoKey[] = Object.keys(KEY_BY_SEMITONE)
  .map(Number)
  .sort((a, b) => a - b)
  .map((semitone) => {
    const name = NAMES[semitone % 12]!;
    return {
      note: `${name}${4 + Math.floor(semitone / 12)}`,
      key: KEY_BY_SEMITONE[semitone]!,
      freq: freqOf(semitone),
      sharp: name.includes("#"),
    };
  });

/** The piano key a computer key plays, or null. */
export const pianoKeyFor = (key: string): PianoKey | null =>
  key === "" ? null : (PIANO_KEYS.find((piano) => piano.key === key.toLowerCase()) ?? null);

export const EMOTE_EVERY_MS = 4_000;

/** Sends the `music` emote at most once every `EMOTE_EVERY_MS`; returns whether it went out. */
export function createMusicEmote(send: (data: unknown) => void = sendPlay) {
  let last = -Infinity;
  return (now: number): boolean => {
    if (now - last < EMOTE_EVERY_MS) return false;
    last = now;
    send({ kind: "emote", emote: "music" });
    return true;
  };
}
