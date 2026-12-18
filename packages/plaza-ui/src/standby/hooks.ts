import type { Orientation } from "@plaza/contracts";
import { useEffect, useState } from "react";

/** The current time, re-rendered every `everyMs`. Never touches the network. */
export function useNow(everyMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduce(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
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
