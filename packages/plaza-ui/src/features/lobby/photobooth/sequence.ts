import { photoShots, retakeCell, type CountdownView, type PhotoLayout } from "@plaza/contracts";
import type { Scene, ScenePerson } from "./scene";

/** `live`: the camera is on it now. `done`: its still is taken. `pending`: still to come. */
export type CellState = "live" | "done" | "pending";

export type SequenceCell = {
  index: number;
  state: CellState;
  /** "2/4" for a strip, "" for a one-shot picture. */
  label: string;
};

export type Sequence = {
  cells: SequenceCell[];
  /** The cell the camera is on, or null once everything is taken. */
  active: number | null;
  /** Cells with a still. */
  taken: number;
  total: number;
  /** 0..1, for the progress bar. */
  progress: number;
  /** The one cell this round retakes, or null. */
  retake: number | null;
};

export type SequenceInput = {
  layout: PhotoLayout;
  phase: "idle" | "posing" | "countdown" | "composing" | "review" | "error";
  /** Per cell: whether a still is held for it (this round, or kept from the last one on a retake). */
  captured: readonly boolean[];
  /** The cell this round retakes (from the session), or null. */
  retake: number | null | undefined;
};

/**
 * Which cell of the picture is live, which are taken and which wait, from what the booth holds. A
 * full round fills the cells in order: the first cell without a still is live. A retake keeps the
 * other cells and puts the camera on its one cell until that is taken. Composing and review show
 * every cell taken.
 */
export function captureSequence({ layout, phase, captured, retake }: SequenceInput): Sequence {
  const total = photoShots(layout);
  const redo = retakeCell(layout, retake);
  const finished = phase === "composing" || phase === "review";
  const has = (i: number) => finished || captured[i] === true;
  let active: number | null = null;
  if (!finished) {
    if (redo !== null && phase === "countdown") active = has(redo) ? null : redo;
    else for (let i = 0; i < total && active === null; i++) if (!has(i)) active = i;
  }
  const cells = Array.from({ length: total }, (_, index): SequenceCell => {
    const state: CellState = index === active ? "live" : has(index) ? "done" : "pending";
    return { index, state, label: total > 1 ? `${index + 1}/${total}` : "" };
  });
  const taken = cells.filter((c) => c.state === "done").length;
  return { cells, active, taken, total, progress: total === 0 ? 0 : taken / total, retake: redo };
}

/**
 * The digit to show over the live cell: 3-2-1 before the first shot, and the seconds to the next
 * shot between the shots of a strip, so everybody knows when to change pose. Null otherwise.
 */
export function cellCountdown(view: CountdownView | null): string | null {
  if (!view) return null;
  if (view.phase === "count") return view.label;
  if (view.phase === "waiting") return String(Math.max(1, Math.ceil(view.ms / 1000)));
  return null;
}

/** Where shot `index` of a round goes: its own cell, or the retaken cell. */
export const cellOfShot = (index: number, retake: number | null): number => retake ?? index;

/**
 * The shots a picture is made of: the stills held per cell, a missing cell repeating the nearest
 * still before it (or after it, for the first) so a tab that slept through a shutter still gets a
 * full strip. Null when there is no still at all.
 */
export function fillShots<T>(held: readonly (T | null | undefined)[], total: number): T[] | null {
  const firstGood = held.find((s) => s !== null && s !== undefined);
  if (firstGood === undefined || firstGood === null) return null;
  const out: T[] = [];
  let last: T = firstGood;
  for (let i = 0; i < total; i++) {
    const s = held[i];
    if (s !== null && s !== undefined) last = s;
    out.push(last);
  }
  return out;
}

/**
 * The preview's scene for this moment: taken cells show their stills frozen at their shutter, the
 * live cell shows the people as they are now, and cells still to come are veiled. `composeScene`
 * draws it the same way it draws the saved file, so the grid on screen is the picture you get.
 */
export function previewScene(
  base: Pick<Scene, "config" | "takenAt" | "roomName">,
  live: ScenePerson[],
  sequence: Sequence,
  stills: readonly (ScenePerson[] | null)[],
  stillTimes: readonly (number | null)[],
): Scene {
  const shots: ScenePerson[][] = [];
  const shotTimes: (number | null)[] = [];
  const pending: number[] = [];
  for (const cell of sequence.cells) {
    const still = stills[cell.index] ?? null;
    if (cell.state === "done" && still) {
      shots.push(still);
      shotTimes.push(stillTimes[cell.index] ?? null);
    } else {
      shots.push(live);
      shotTimes.push(null);
      if (cell.state === "pending") pending.push(cell.index);
    }
  }
  return { ...base, shots, shotTimes, pending };
}
