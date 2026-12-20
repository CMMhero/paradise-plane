import { useEffect } from "react";
import type { TimerPhase } from "@plaza/contracts";
import { useFocus } from "./use-focus";

/**
 * What happens when a focus or break block ends: a short chime and a browser notification, so a
 * timer in a background tab still gets noticed. Both are per device (localStorage), not part of the
 * server's timer settings. The notification needs the browser's permission, which it only grants
 * on a click, so it is asked for when the person switches it on.
 */

export type FocusAlertPrefs = { sound: boolean; notify: boolean };

const PREFS_KEY = "plaza.focus.alerts";
const ALERTED_KEY = "plaza.focus.alerted";
/** An end this old is not announced: the block ended long ago, nobody wants a chime now. */
const STALE_MS = 2 * 60_000;

const DEFAULTS: FocusAlertPrefs = { sound: true, notify: false };

function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readAlertPrefs(): FocusAlertPrefs {
  try {
    const raw = store()?.getItem(PREFS_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<FocusAlertPrefs>;
    return { sound: parsed.sound ?? DEFAULTS.sound, notify: parsed.notify ?? DEFAULTS.notify };
  } catch {
    return DEFAULTS;
  }
}

export function saveAlertPrefs(prefs: FocusAlertPrefs): void {
  try {
    store()?.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Private windows and blocked storage: the choice just lasts until reload.
  }
}

export const notificationsSupported = (): boolean => typeof Notification !== "undefined";

/** "granted", "denied", "default", or "unsupported". */
export const notificationPermission = (): NotificationPermission | "unsupported" =>
  notificationsSupported() ? Notification.permission : "unsupported";

/** Asks the browser for permission. Call it from a click. */
export async function askNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationsSupported()) return "unsupported";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

let audio: AudioContext | null = null;

/** The chime: a rising two-note ping after a focus block, a falling one after a break. Needs no sound file. */
export function playChime(phase: TimerPhase): void {
  const Ctor =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!Ctor) return;
  try {
    audio ??= new Ctor();
    const ctx = audio;
    void ctx.resume();
    const notes = phase === "focus" ? [659.25, 880] : [880, 659.25];
    const start = ctx.currentTime + 0.02;
    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = hz;
      const at = start + i * 0.22;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.95);
    });
  } catch {
    // No audio device or autoplay blocked: the notification still shows.
  }
}

/** What the notification says when a block of `phase` has just ended. */
export const alertText = (phase: TimerPhase): { title: string; body: string } =>
  phase === "focus"
    ? { title: "Focus block done", body: "Nice work. Take a break." }
    : { title: "Break over", body: "Ready for the next focus block?" };

function showNotification(phase: TimerPhase): void {
  if (notificationPermission() !== "granted") return;
  const { title, body } = alertText(phase);
  try {
    const note = new Notification(title, { body, tag: "plaza-focus", icon: undefined });
    note.onclick = () => {
      window.focus();
      note.close();
    };
  } catch {
    // Some mobile browsers only allow notifications through a service worker.
  }
}

/** Fires the alert for a block that ended: a chime and a notification, per the saved choices. */
export function alertBlockEnded(phase: TimerPhase, prefs: FocusAlertPrefs = readAlertPrefs()): void {
  if (prefs.sound) playChime(phase);
  if (prefs.notify) showNotification(phase);
}

/**
 * Whether `endsAt` is new news. Several roots (the navbar button, the Focus page) and several tabs
 * watch the same timer, so the end is claimed in localStorage and only the first one alerts.
 */
export function claimAlert(endsAt: string, now = Date.now()): boolean {
  const at = Date.parse(endsAt);
  if (!Number.isFinite(at) || now - at > STALE_MS) return false;
  const s = store();
  try {
    if (s?.getItem(ALERTED_KEY) === endsAt) return false;
    s?.setItem(ALERTED_KEY, endsAt);
  } catch {
    // Without storage every root may alert; a duplicate chime beats a missed one.
  }
  return true;
}

/**
 * Mount once per root that shows the timer. Schedules the alert for the running block's end and
 * also checks when the tab wakes up, since a background tab's timers can run late or not at all.
 */
export function useFocusAlerts(): void {
  const { data } = useFocus();
  const timer = data?.timer ?? null;
  const running = timer?.status === "running" && timer.ends_at !== null;
  const endsAt = running ? timer.ends_at : null;
  const phase = timer?.phase ?? null;
  const skewBase = data ? Date.parse(data.server_time) - Date.now() : 0;

  useEffect(() => {
    if (!endsAt || !phase) return;
    const fire = () => {
      if (claimAlert(endsAt)) alertBlockEnded(phase);
    };
    const wait = Date.parse(endsAt) - (Date.now() + skewBase);
    const id = window.setTimeout(fire, Math.max(0, wait));
    const wake = () => {
      if (document.visibilityState === "visible" && Date.parse(endsAt) - (Date.now() + skewBase) <= 0) fire();
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [endsAt, phase, skewBase]);
}
