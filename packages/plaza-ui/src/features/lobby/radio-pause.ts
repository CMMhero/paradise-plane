import { radioPlayer, type PlayerState } from "../radio/radio-player";
import { playFrame, readPlay, writePlay } from "./world-play";

/**
 * Pause and resume for the lobby's radios.
 *
 * The desk radio (`prop:radio`) plays pretend music for you alone: nothing is sent, nothing is
 * heard. Its on/off stays in per-account storage as before (`radioOn`); paused is remembered for
 * this browser session only, per person (`sessionStorage`, in memory when blocked).
 *
 * The jukebox (`prop:jukebox`) fronts the real Plaza radio (radio-player.ts, one audio element for
 * the visit). It is local too: pausing drops your stream, nobody else's. While the radio plays, the
 * jukebox pauses it; after that it resumes the station it paused; otherwise it opens the radio.
 */

export type DeskRadio = "off" | "on" | "paused";

/** Off turns on; on pauses; paused resumes. */
export const nextDeskRadio = (state: DeskRadio): DeskRadio => (state === "on" ? "paused" : "on");

export const deskRadioVerb = (state: DeskRadio): string =>
  state === "off" ? "Turn the radio on" : state === "on" ? "Pause the radio" : "Resume the radio";

export const deskRadioLine = (state: DeskRadio): string =>
  state === "on" ? "📻 Soft music plays (only for you)." : state === "paused" ? "📻 ⏸ Paused." : "📻 Off.";

const memory = new Map<string, string>();
const sessionKey = (key: string) => `plaza.lobby.session.${playFrame()?.you ?? "anon"}.${key}`;

function readSession(key: string): string | null {
  const full = sessionKey(key);
  try {
    return window.sessionStorage.getItem(full) ?? memory.get(full) ?? null;
  } catch {
    return memory.get(full) ?? null;
  }
}

function writeSession(key: string, value: string | null): void {
  const full = sessionKey(key);
  if (value === null) memory.delete(full);
  else memory.set(full, value);
  try {
    if (value === null) window.sessionStorage.removeItem(full);
    else window.sessionStorage.setItem(full, value);
  } catch {
    // Private windows: the in-memory copy lasts the visit.
  }
}

/** For tests. */
export const resetRadioPause = () => {
  memory.clear();
  try {
    for (const key of Object.keys(window.sessionStorage))
      if (key.startsWith("plaza.lobby.session.")) window.sessionStorage.removeItem(key);
  } catch {
    // Nothing stored.
  }
};

export function deskRadio(): DeskRadio {
  if (!readPlay<boolean>("radioOn", false)) return "off";
  return readSession("radioPaused") === "1" ? "paused" : "on";
}

/** One press of the desk radio: the state it is in now. */
export function pressDeskRadio(): DeskRadio {
  const next = nextDeskRadio(deskRadio());
  writePlay("radioOn", true);
  writeSession("radioPaused", next === "paused" ? "1" : null);
  return next;
}

export type JukeboxAction = "pause" | "resume" | "open";

type Player = Pick<typeof radioPlayer, "pause" | "play"> & { snapshot: () => Pick<PlayerState, "status" | "station"> };

/** What the jukebox does now: pause what plays, resume what it paused, or open the radio. */
export function jukeboxAction(player: Pick<PlayerState, "status" | "station">, paused: string | null): JukeboxAction {
  if ((player.status === "playing" || player.status === "connecting") && player.station) return "pause";
  return paused ? "resume" : "open";
}

export const jukeboxVerb = (action: JukeboxAction): string =>
  action === "pause" ? "Pause the radio" : action === "resume" ? "Resume the radio" : "Pick a song";

export const jukeboxNow = (player: Player = radioPlayer): JukeboxAction =>
  jukeboxAction(player.snapshot(), readSession("jukeboxPaused"));

/** The jukebox shows paused (lights still, record stopped) when it paused the radio and nothing plays. */
export const jukeboxPaused = (player: Player = radioPlayer): boolean => jukeboxNow(player) === "resume";

/**
 * One press of the jukebox. Returns what it did; "open" means the caller opens the radio page.
 * Runs inside the tap or key press that used it where it can, so the browser lets the sound start.
 */
export function pressJukebox(player: Player = radioPlayer): JukeboxAction {
  const action = jukeboxNow(player);
  if (action === "pause") {
    const station = player.snapshot().station!;
    player.pause();
    writeSession("jukeboxPaused", station);
  } else if (action === "resume") {
    const station = readSession("jukeboxPaused")!;
    writeSession("jukeboxPaused", null);
    player.play(station);
  }
  return action;
}
