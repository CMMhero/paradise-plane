import { Pause, Play, Volume2 } from "lucide-react";
import { useEffect } from "react";
import { Button } from "../../components/ui/button";
import { Section } from "../../components/ui/card";
import { ambient, CHANNELS, useAmbient } from "./ambient";

/**
 * Rain, a desk fan and brown noise, generated in the browser. Nothing plays until the person
 * presses Play. Volumes are saved on this browser, per person.
 */
export function SoundMixer({ sub }: { sub: string }) {
  const sound = useAmbient();

  useEffect(() => {
    ambient.use(sub);
  }, [sub]);

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <Volume2 className="size-4 text-secondary" aria-hidden /> Sound
        </span>
      }
    >
      <ul className="flex flex-col gap-3">
        {CHANNELS.map((channel) => (
          <li key={channel.id} className="grid grid-cols-[1fr_2.5rem] items-center gap-x-3 gap-y-1">
            <label htmlFor={`sound-${channel.id}`} className="text-13 font-medium">
              {channel.label}
            </label>
            <output htmlFor={`sound-${channel.id}`} className="text-right text-13 text-secondary tabular-nums">
              {sound.volumes[channel.id]}
            </output>
            <input
              id={`sound-${channel.id}`}
              type="range"
              min={0}
              max={100}
              step={1}
              value={sound.volumes[channel.id]}
              onChange={(event) => ambient.setVolume(channel.id, Number(event.target.value))}
              className="col-span-2 h-6 w-full accent-(--bg-accent-primary)"
            />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => ambient.toggle()} aria-pressed={sound.playing}>
          {sound.playing ? <Pause /> : <Play />}
          {sound.playing ? "Pause sound" : "Play sound"}
        </Button>
        <label className="flex min-h-10 items-center gap-2 text-13 sm:min-h-0">
          <input
            type="checkbox"
            checked={sound.fadeAtBreak}
            onChange={(event) => ambient.setFadeAtBreak(event.target.checked)}
            className="size-4 accent-(--bg-accent-primary)"
          />
          Fade out at break
        </label>
      </div>
      {sound.unsupported && (
        <p className="text-13 text-secondary" role="status">
          This browser can't play sound.
        </p>
      )}
    </Section>
  );
}
