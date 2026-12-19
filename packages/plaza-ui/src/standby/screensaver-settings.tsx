import { Eye } from "lucide-react";
import { Button } from "../components/ui/button";
import { Section } from "../components/ui/card";
import { cn } from "../lib/utils";
import {
  SCREENSAVER_MINUTES,
  requestScreensaverPreview,
  screensaverStore,
  useScreensaverSettings,
  type ScreensaverMinutes,
} from "../screensaver";

const label = (minutes: ScreensaverMinutes) => (minutes === 0 ? "Off" : `${minutes} min`);

/** The screensaver choice for this device. Space shows it; this card only stores the choice and asks for a preview. */
export function ScreensaverSettingsCard() {
  const settings = useScreensaverSettings();
  const current = settings.enabled ? settings.minutes : 0;
  return (
    <Section title="Screensaver">
      <p className="text-13 text-secondary">
        Show your Display over Space after you stop using it. Any key, click or touch brings Space back. This setting is
        for this device only.
      </p>
      <div role="radiogroup" aria-label="Start the screensaver after" className="flex flex-wrap gap-1.5">
        {SCREENSAVER_MINUTES.map((minutes) => (
          <button
            key={minutes}
            type="button"
            role="radio"
            aria-checked={current === minutes}
            onClick={() => screensaverStore.write({ minutes, enabled: minutes > 0 })}
            className={cn(
              "h-7 rounded-lg border px-3 text-13 outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50 max-sm:h-10",
              current === minutes
                ? "border-transparent bg-accent-primary text-on-color"
                : "border-subtle bg-surface-1 hover:bg-layer-2",
            )}
          >
            {label(minutes)}
          </button>
        ))}
      </div>
      <Button size="sm" variant="outline" className="self-start" onClick={requestScreensaverPreview}>
        <Eye /> Preview now
      </Button>
    </Section>
  );
}
