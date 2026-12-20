import { AUTO_OFF } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { MonitorPlay } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Button } from "../components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";
import { autoStore, fetchMySettings } from "./api";
import { useBattery } from "./hooks";
import { autoEnterReason, isTypingTarget, type EnterReason } from "./lib";
import { enterFullscreen } from "./standby-screen";
import { usePlazaLocation } from "../plaza-context";

const AUTO_CHECK_MS = 10_000;

/**
 * Someone is mid-form: a field has focus, or a form field differs from its initial value. Auto
 * enter waits, so an idle timer never hides a half-written note. Controlled React inputs that
 * never set a default value can't be told apart, so focus is the main signal there.
 */
function hasUnsavedInput(): boolean {
  if (isTypingTarget(document.activeElement)) return true;
  return [...document.querySelectorAll("form input, form textarea")].some((field) =>
    field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")
      ? field.checked !== field.defaultChecked
      : (field as HTMLInputElement | HTMLTextAreaElement).value !==
        (field as HTMLInputElement | HTMLTextAreaElement).defaultValue,
  );
}

/**
 * Standby from anywhere in Plaza: the header button (`showButton`, off in the page frame, where only the keys and auto enter remain), Shift+S, and (only when turned on for this
 * browser or board) auto enter after idle minutes or on the charger. Standby returns to the page
 * it was opened from.
 */
export function StandbyLauncher({ showButton = true }: { showButton?: boolean } = {}) {
  const { href } = usePlazaLocation();
  const navigate = useNavigate();
  const location = useLocation();
  const battery = useBattery();
  const local = autoStore.read();
  const remote = useQuery({
    queryKey: ["standby-auto"],
    queryFn: async () => (await fetchMySettings()).auto,
    enabled: local === null,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  const auto = local ?? remote.data ?? AUTO_OFF;
  const [mountedAt] = useState(Date.now);
  const lastInput = useRef(mountedAt);
  const here = location.pathname + location.search;

  const enter = (reason: EnterReason) => {
    if (reason === "manual") enterFullscreen();
    void navigate(`${href("/standby")}?from=${encodeURIComponent(here)}&start=${reason}`);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      lastInput.current = Date.now();
      const shortcut = event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && event.code === "KeyS";
      if (shortcut && !event.repeat && !isTypingTarget(event.target)) {
        event.preventDefault();
        enter("manual");
      }
    };
    const onInput = () => {
      lastInput.current = Date.now();
    };
    const events = ["pointerdown", "pointermove", "wheel", "touchstart"] as const;
    window.addEventListener("keydown", onKey);
    for (const name of events) window.addEventListener(name, onInput, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      for (const name of events) window.removeEventListener(name, onInput);
    };
  });

  useEffect(() => {
    if (!auto.when_charging && auto.idle_minutes === null) return;
    const id = setInterval(() => {
      if (document.visibilityState !== "visible" || hasUnsavedInput()) return;
      const reason = autoEnterReason(auto, battery?.charging ?? null, Date.now() - lastInput.current);
      if (reason) enter(reason);
    }, AUTO_CHECK_MS);
    return () => clearInterval(id);
  });

  if (!showButton) return null;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="sm" onClick={() => enter("manual")} aria-keyshortcuts="Shift+S">
          <MonitorPlay />
          <span className="hidden sm:inline">Standby</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>Full-screen Standby (Shift+S)</TooltipContent>
    </Tooltip>
  );
}
