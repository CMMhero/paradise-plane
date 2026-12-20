import { Eye } from "lucide-react";
import { Button } from "../components/ui/button";
import { Section } from "../components/ui/card";
import { RadioGroup, RadioGroupItem } from "../components/ui/radio-group";
import { Label } from "../components/ui/label";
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
      <RadioGroup
        aria-label="Start the screensaver after"
        className="flex flex-wrap gap-1.5"
        value={String(current)}
        onValueChange={(next) => {
          const minutes = Number(next) as ScreensaverMinutes;
          screensaverStore.write({ minutes, enabled: minutes > 0 });
        }}
      >
        {SCREENSAVER_MINUTES.map((minutes) => (
          <Label
            key={minutes}
            htmlFor={`screensaver-${minutes}`}
            className="relative h-7 cursor-pointer rounded-lg border border-subtle bg-surface-1 px-3 text-13 leading-normal font-regular hover:bg-layer-2 has-focus-visible:ring-3 has-focus-visible:ring-accent-strong/50 has-data-[state=checked]:border-transparent has-data-[state=checked]:bg-accent-primary has-data-[state=checked]:text-on-color max-sm:h-10"
          >
            <RadioGroupItem id={`screensaver-${minutes}`} value={String(minutes)} className="sr-only" />
            {label(minutes)}
          </Label>
        ))}
      </RadioGroup>
      <Button size="sm" variant="outline" className="self-start" onClick={requestScreensaverPreview}>
        <Eye /> Preview now
      </Button>
    </Section>
  );
}
