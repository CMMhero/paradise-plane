import type { AutoEnter } from "@plaza/contracts";
import type { NightWindow } from "@plaza/contracts";

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
};

/** Whether `now` (tablet local time) falls in the night window. Windows may cross midnight. */
export function isNight(now: Date, window: NightWindow | null): boolean {
  if (!window) return false;
  const start = minutesOf(window.start);
  const end = minutesOf(window.end);
  const current = now.getHours() * 60 + now.getMinutes();
  if (start === end) return false;
  return start < end ? current >= start && current < end : current >= start || current < end;
}

export const BURN_IN_STEP_MS = 3 * 60_000;
const BURN_IN_OFFSETS = [
  [0, 0],
  [3, 2],
  [-2, 3],
  [2, -3],
  [-3, -1],
] as const;

/** Pixel offset for the whole board, moved every few minutes so nothing sits still long enough to burn in. */
export function burnInOffset(now: Date, reduceMotion: boolean): readonly [number, number] {
  if (reduceMotion) return [0, 0];
  return BURN_IN_OFFSETS[Math.floor(now.getTime() / BURN_IN_STEP_MS) % BURN_IN_OFFSETS.length]!;
}

/** Charging also needs this long without input, so picking the device up never flips it into Standby. */
export const IDLE_WHEN_CHARGING_MS = 60_000;

/** Why Standby is showing. Only a board that entered on the charger leaves when it is unplugged. */
export type EnterReason = "manual" | "charging" | "idle";

/** Whether auto enter fires now. Both triggers are off unless someone turned them on. */
export function autoEnterReason(auto: AutoEnter, charging: boolean | null, idleMs: number): EnterReason | null {
  if (auto.when_charging && charging === true && idleMs >= IDLE_WHEN_CHARGING_MS) return "charging";
  if (auto.idle_minutes !== null && idleMs >= auto.idle_minutes * 60_000) return "idle";
  return null;
}

/** The dedicated `/standby` screen: waiting, or showing the board for a reason. */
export type Mode = { kind: "watching" } | { kind: "active"; reason: EnterReason };
export type ModeState = { mode: Mode; charging: boolean | null; lastInput: number };

export type ModeEvent =
  | { type: "tick"; now: number; auto: AutoEnter }
  | { type: "input"; now: number }
  | { type: "charging"; charging: boolean; now: number }
  | { type: "start"; reason: EnterReason }
  | { type: "stop"; now: number };

export function modeReducer(state: ModeState, event: ModeEvent): ModeState {
  switch (event.type) {
    case "tick": {
      if (state.mode.kind !== "watching") return state;
      const reason = autoEnterReason(event.auto, state.charging, event.now - state.lastInput);
      return reason ? { ...state, mode: { kind: "active", reason } } : state;
    }
    case "input":
      return state.mode.kind === "watching" ? { ...state, lastInput: event.now } : state;
    case "charging": {
      const unplugged = !event.charging && state.mode.kind === "active" && state.mode.reason === "charging";
      return {
        charging: event.charging,
        mode: unplugged ? { kind: "watching" } : state.mode,
        lastInput: event.charging && state.mode.kind === "watching" ? event.now : state.lastInput,
      };
    }
    case "start":
      return { ...state, mode: { kind: "active", reason: event.reason } };
    case "stop":
      return { ...state, mode: { kind: "watching" }, lastInput: event.now };
  }
}

/** Keys and clicks typed into a field are input, not a request to leave or enter Standby. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** A click on a control (a timer's Start, the Exit button) uses the control instead of leaving. */
export function isControlTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("button, a, input, select, textarea, [role=button]") !== null;
}
export const pad2 = (n: number) => String(n).padStart(2, "0");

export const clockText = (date: Date, seconds = false) =>
  `${pad2(date.getHours())}:${pad2(date.getMinutes())}${seconds ? `:${pad2(date.getSeconds())}` : ""}`;

/** `YYYY-MM-DD` of a local date. */
export const localDate = (date: Date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

/** "12:04", or "Tue 12:04" when not today. */
export function asOfText(iso: string, now: Date): string {
  const date = new Date(iso);
  const time = clockText(date);
  return localDate(date) === localDate(now)
    ? time
    : `${date.toLocaleDateString("en-GB", { weekday: "short" })} ${time}`;
}
