import { Pause, Play, Volume2 } from "lucide-react";
import { useEffect } from "react";
import { Button } from "../../components/ui/button";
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
    <section className="rounded-xl border bg-layer-1 p-5" aria-labelledby="sound-heading">
      <div className="flex items-center gap-2">
        <Volume2 className="size-4 text-secondary" aria-hidden />
        <h2 id="sound-heading" className="text-14 font-semibold">
          Sound
        </h2>
      </div>
      <p className="mt-1 text-14 text-secondary">Made on your computer while you listen. Nothing is downloaded.</p>
      <ul className="mt-4 flex flex-col gap-3">
        {CHANNELS.map((channel) => (
          <li key={channel.id} className="grid grid-cols-[1fr_2.5rem] items-center gap-x-3 gap-y-1">
            <label htmlFor={`sound-${channel.id}`} className="text-14 font-medium">
              {channel.label} <span className="font-regular text-secondary">{channel.hint}</span>
            </label>
            <output htmlFor={`sound-${channel.id}`} className="text-right text-14 text-secondary tabular-nums">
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
              className="col-span-2 w-full accent-accent-primary"
            />
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button onClick={() => ambient.toggle()} aria-pressed={sound.playing}>
          {sound.playing ? <Pause /> : <Play />}
          {sound.playing ? "Pause sound" : "Play sound"}
        </Button>
        <label className="flex items-center gap-2 text-14">
          <input
            type="checkbox"
            checked={sound.fadeAtBreak}
            onChange={(event) => ambient.setFadeAtBreak(event.target.checked)}
            className="size-4 accent-accent-primary"
          />
          Fade out at the break
        </label>
      </div>
      <p className="mt-2 min-h-5 text-14 text-secondary" role="status">
        {sound.unsupported ? "This browser can't generate sound." : ""}
      </p>
    </section>
  );
}
