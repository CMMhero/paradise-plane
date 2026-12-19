import type { Appearance, Orientation } from "@plaza/contracts";
import { useEffect, useState } from "react";
import { applyAppearance } from "../lib/appearance";

/** The current time, re-rendered every `everyMs`. Never touches the network. */
export function useNow(everyMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/** The OS asks for less motion, or the person chose it in Space (`data-gerak="kurangi"` on `<html>`). */
export function useReducedMotion(): boolean {
  const read = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.gerak === "kurangi";
  const [reduce, setReduce] = useState(read);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduce(read());
    query.addEventListener("change", onChange);
    const watch = new MutationObserver(onChange);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-gerak"] });
    onChange();
    return () => {
      query.removeEventListener("change", onChange);
      watch.disconnect();
    };
  }, []);
  return reduce;
}

/** Keep the screen on while `active`. The browser drops the lock when the page hides, so it is taken again on return. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (cancelled) void lock.release();
      } catch {
        // Denied (battery saver, no user gesture yet): the screen follows the system timeout.
      }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, [active]);
}

type BatteryManager = EventTarget & { charging: boolean; level: number };
type NavigatorWithBattery = Navigator & { getBattery?: () => Promise<BatteryManager> };

/** Charging state and level, or null where the Battery Status API is missing (iPad, Firefox). */
export function useBattery(): { charging: boolean; level: number } | null {
  const [battery, setBattery] = useState<{ charging: boolean; level: number } | null>(null);
  useEffect(() => {
    const getBattery = (navigator as NavigatorWithBattery).getBattery;
    if (!getBattery) return;
    let manager: BatteryManager | null = null;
    const read = () => manager && setBattery({ charging: manager.charging, level: manager.level });
    void getBattery
      .call(navigator)
      .then((m) => {
        manager = m;
        read();
        m.addEventListener("chargingchange", read);
        m.addEventListener("levelchange", read);
      })
      .catch(() => {});
    return () => {
      manager?.removeEventListener("chargingchange", read);
      manager?.removeEventListener("levelchange", read);
    };
  }, []);
  return battery;
}

/** Which layout this screen shows. Follows rotation on phones and tablets. */
export function useOrientation(): Orientation {
  const query = "(orientation: portrait)";
  const [portrait, setPortrait] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const onChange = () => setPortrait(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return portrait ? "portrait" : "landscape";
}

const IDLE_EVENTS = ["pointermove", "pointerdown", "keydown", "touchstart", "wheel"] as const;

/** True once nothing has touched the page for `afterMs`. Any pointer or key input clears it. */
export function useIdle(afterMs: number): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let timer = setTimeout(() => setIdle(true), afterMs);
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), afterMs);
    };
    for (const name of IDLE_EVENTS) window.addEventListener(name, wake, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const name of IDLE_EVENTS) window.removeEventListener(name, wake);
    };
  }, [afterMs]);
  return idle;
}

/**
 * Fullscreen state for the page. `supported` is false where the API is missing (iPhone Safari),
 * so callers can show the Add to Home Screen hint instead of a dead button.
 */
export function useFullscreen(): { supported: boolean; active: boolean; toggle: () => void } {
  const [active, setActive] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const onChange = () => setActive(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const supported = typeof document.documentElement.requestFullscreen === "function";
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  };
  return { supported, active, toggle };
}

/** `viewport-fit=cover` while mounted, so `env(safe-area-inset-*)` reports the notch and the home bar. */
export function useViewportCover(): void {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!meta || meta.content.includes("viewport-fit")) return;
    const before = meta.content;
    meta.content = `${before}, viewport-fit=cover`;
    return () => {
      meta.content = before;
    };
  }, []);
}

/**
 * Wear a snapshot of someone's Space look while mounted: a paired screen's own page, which has no
 * Space session. Undone on unmount or when the snapshot changes, so a feed refresh that brings a
 * new look swaps it in place.
 */
export function useAppearance(appearance: Appearance | null | undefined): void {
  const key = JSON.stringify(appearance ?? null);
  useEffect(() => applyAppearance(JSON.parse(key) as Appearance | null), [key]);
}
