import { Minus, Plus, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import {
  clampOctave,
  createMusicEmote,
  keyLabel,
  MAX_OCTAVE_SHIFT,
  pianoKeyFor,
  PIANO_KEYS,
  shiftedFreq,
  shiftedNote,
  type PianoKey,
} from "./piano-notes";
import { usePanelStation } from "./panel-stations";
import type { ObjectPanelProps } from "./world-objects";
import { readPlay, stepFeat, writePlay } from "./world-play";

/** Notes played that earn the Fingers on the keys feat. */
const NOTES_FOR_FEAT = 30;

/**
 * The lounge keyboard: two octaves (C4 to B5), played by tapping or from the computer keyboard while the panel
 * has focus: A S D F G H J K L ; ' and Enter are the white keys, W E T Y U O P [ ] \ the sharps. Z and X (or the
 * octave buttons) move the whole keyboard down or up to two octaves. Sound is WebAudio, created on the first
 * key (a user gesture); the mute switch is kept per account. While you play, at most once every
 * `EMOTE_EVERY_MS` the existing `music` emote goes out, so people nearby see notes float up: no
 * new network, nothing else is sent.
 */

// ---------------------------------------------------------------------------------------------
// Sound
// ---------------------------------------------------------------------------------------------

type AudioCtor = typeof AudioContext;

function useAudio() {
  const ref = useRef<AudioContext | null>(null);
  useEffect(
    () => () => {
      void ref.current?.close();
      ref.current = null;
    },
    [],
  );
  return (freq: number) => {
    const Ctor: AudioCtor | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctor) return;
    try {
      ref.current ??= new Ctor();
      const audio = ref.current;
      if (audio.state === "suspended") void audio.resume();
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const t = audio.currentTime;
      osc.type = "triangle";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + 0.75);
    } catch {
      // No audio device: the keys still light up.
    }
  };
}

// ---------------------------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------------------------

export function PianoPanel({ object }: ObjectPanelProps) {
  const show = usePanelStation(object);
  const [muted, setMuted] = useState(() => readPlay("piano.muted", false));
  const [lit, setLit] = useState<ReadonlySet<string>>(new Set());
  const [octave, setOctave] = useState(0);
  const octaveRef = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const emote = useRef(createMusicEmote());
  const sound = useAudio();

  useEffect(() => rootRef.current?.focus({ preventScroll: true }), []);

  const play = (piano: PianoKey) => {
    if (!muted) sound(shiftedFreq(piano, octaveRef.current));
    emote.current(Date.now());
    show(PIANO_KEYS.indexOf(piano));
    stepFeat("play-keys", NOTES_FOR_FEAT);
    setLit((now) => new Set(now).add(piano.note));
    window.setTimeout(
      () =>
        setLit((now) => {
          const next = new Set(now);
          next.delete(piano.note);
          return next;
        }),
      160,
    );
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    const lower = event.key.toLowerCase();
    if (lower === "z" || lower === "x") {
      event.preventDefault();
      moveOctave(lower === "z" ? -1 : 1);
      return;
    }
    const piano = pianoKeyFor(event.key);
    if (!piano) return;
    event.preventDefault();
    play(piano);
  };
  const moveOctave = (by: number) => {
    octaveRef.current = clampOctave(octaveRef.current + by);
    setOctave(octaveRef.current);
  };
  const toggleMute = () => {
    setMuted(!muted);
    writePlay("piano.muted", !muted);
  };

  const whites = PIANO_KEYS.filter((piano) => !piano.sharp);
  const sharps = PIANO_KEYS.filter((piano) => piano.sharp);
  // A sharp sits on the line after the white key one step below it.
  const leftOf = (piano: PianoKey) => {
    const below = PIANO_KEYS[PIANO_KEYS.indexOf(piano) - 1]!;
    return ((whites.indexOf(below) + 1) / whites.length) * 100;
  };

  return (
    <div
      ref={rootRef}
      data-lobby-app
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="flex flex-col gap-3 p-4 outline-none"
      aria-label="Keyboard"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-40 flex-1 text-12 text-secondary pointer-coarse:hidden">
          Tap the keys, or press A to &apos; and Enter (W to \ for sharps). Z and X change octave.
        </p>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Octave down (Z)"
            disabled={octave <= -MAX_OCTAVE_SHIFT}
            onClick={() => moveOctave(-1)}
          >
            <Minus aria-hidden />
          </Button>
          <span className="min-w-14 text-center text-12 text-secondary tabular-nums" aria-live="polite">
            {shiftedNote(PIANO_KEYS[0]!, octave)} to {shiftedNote(PIANO_KEYS.at(-1)!, octave)}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Octave up (X)"
            disabled={octave >= MAX_OCTAVE_SHIFT}
            onClick={() => moveOctave(1)}
          >
            <Plus aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={muted ? "Turn sound on" : "Mute"}
            aria-pressed={muted}
            onClick={toggleMute}
          >
            {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
          </Button>
        </div>
      </div>
      {/* Real keys are wide enough for a thumb: on a phone the keyboard scrolls sideways, by the strip under the keys. */}
      <div data-scroll-x className="-mx-4 overflow-x-auto px-4 pb-6 pointer-fine:pb-1">
        <div className="relative flex h-40 touch-none select-none pointer-coarse:min-w-[35rem]">
          {whites.map((piano) => (
            <Button
              variant="ghost"
              key={piano.note}
              type="button"
              aria-label={shiftedNote(piano, octave)}
              onPointerDown={(event) => {
                event.preventDefault();
                play(piano);
              }}
              onClick={(event) => event.detail === 0 && play(piano)}
              className={cn(
                "h-full min-w-0! flex-1 items-end rounded-b-md rounded-t-none bg-white shadow-raised-100 p-0 pb-2 text-12 text-tertiary hover:bg-white",
                lit.has(piano.note) && "bg-accent-primary/30",
              )}
            >
              {keyLabel(piano)}
            </Button>
          ))}
          {sharps.map((piano) => (
            <Button
              variant="ghost"
              key={piano.note}
              type="button"
              aria-label={shiftedNote(piano, octave)}
              onPointerDown={(event) => {
                event.preventDefault();
                play(piano);
              }}
              onClick={(event) => event.detail === 0 && play(piano)}
              style={{ left: `${leftOf(piano)}%`, width: `${60 / whites.length}%` }}
              className={cn(
                "absolute top-0 z-10 h-24 min-w-0! -translate-x-1/2 rounded-b-md rounded-t-none bg-layer-2 p-0 text-12 text-secondary hover:bg-layer-3",
                lit.has(piano.note) && "bg-accent-primary",
              )}
            >
              <span className="mt-auto flex h-full items-end justify-center pb-1">{keyLabel(piano)}</span>
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
