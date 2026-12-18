import { useSyncExternalStore } from "react";

/**
 * Ambient sound made in the browser with WebAudio: nothing is downloaded and nothing needs a
 * licence. The context is created only inside a click handler (`toggle`), as browsers require.
 * One engine lives for the whole page, so sound keeps playing when the person changes page.
 */

export type ChannelId = "rain" | "fan" | "brown";
type NoiseKind = "white" | "pink" | "brown";
type FilterSpec = readonly [BiquadFilterType, number, number?];

export type Channel = {
  id: ChannelId;
  label: string;
  hint: string;
  noise: NoiseKind;
  filters: readonly FilterSpec[];
  /** Gain at volume 100, so the three sit at a similar loudness. */
  peak: number;
};

export const CHANNELS: readonly Channel[] = [
  {
    id: "rain",
    label: "Hujan",
    hint: "Rain",
    noise: "white",
    filters: [
      ["highpass", 900],
      ["lowpass", 7000],
    ],
    peak: 0.35,
  },
  {
    id: "fan",
    label: "Kipas angin",
    hint: "Desk fan",
    noise: "pink",
    filters: [
      ["lowpass", 500],
      ["peaking", 120, 4],
    ],
    peak: 0.6,
  },
  {
    id: "brown",
    label: "Brown noise",
    hint: "Deep and steady",
    noise: "brown",
    filters: [["lowpass", 900]],
    peak: 0.5,
  },
];

export type Volumes = Record<ChannelId, number>;
export const DEFAULT_VOLUMES: Volumes = { rain: 60, fan: 25, brown: 0 };

const clampVolume = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : fallback;

/** Read saved volumes, ignoring anything that is not a 0 to 100 number. */
export function parseVolumes(raw: string | null): Volumes {
  try {
    const data: unknown = raw ? JSON.parse(raw) : null;
    const saved = typeof data === "object" && data !== null ? (data as Partial<Record<ChannelId, unknown>>) : {};
    return {
      rain: clampVolume(saved.rain, DEFAULT_VOLUMES.rain),
      fan: clampVolume(saved.fan, DEFAULT_VOLUMES.fan),
      brown: clampVolume(saved.brown, DEFAULT_VOLUMES.brown),
    };
  } catch {
    return { ...DEFAULT_VOLUMES };
  }
}

/** The volumes are saved per person, so a shared computer keeps each person's own mix. */
export const storageKey = (sub: string) => `plaza-ambient:${sub}`;

const fadeKey = (sub: string) => `${storageKey(sub)}:fade`;

/** Four seconds of noise that loops without a seam audible as a click. */
export function noiseSamples(kind: NoiseKind, length: number, random: () => number = Math.random): Float32Array {
  const out = new Float32Array(length);
  let last = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = random() * 2 - 1;
    if (kind === "brown") {
      last = (last + 0.02 * white) / 1.02;
      out[i] = last * 3.5;
    } else if (kind === "pink") {
      b0 = 0.99765 * b0 + white * 0.099;
      b1 = 0.963 * b1 + white * 0.2965;
      b2 = 0.57 * b2 + white * 1.0526;
      out[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
    } else out[i] = white * 0.5;
  }
  return out;
}

export type AmbientState = {
  playing: boolean;
  volumes: Volumes;
  /** Fade the sound out when a focus block ends and the break starts. */
  fadeAtBreak: boolean;
  unsupported: boolean;
};

const SMOOTHING_S = 0.3;
const FADE_OUT_S = 4;

type Graph = { ctx: AudioContext; gains: Record<ChannelId, GainNode> };

function createEngine() {
  let graph: Graph | null = null;
  let sub: string | null = null;
  let state: AmbientState = { playing: false, volumes: { ...DEFAULT_VOLUMES }, fadeAtBreak: true, unsupported: false };
  const listeners = new Set<() => void>();

  const publish = (next: Partial<AmbientState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };

  function build(): Graph | null {
    const Context =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return null;
    const ctx = new Context();
    const gains = {} as Record<ChannelId, GainNode>;
    for (const channel of CHANNELS) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
      buffer.copyToChannel(noiseSamples(channel.noise, buffer.length) as Float32Array<ArrayBuffer>, 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      let node: AudioNode = source;
      for (const [type, frequency, q] of channel.filters) {
        const filter = ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = frequency;
        if (q) filter.Q.value = q;
        node.connect(filter);
        node = filter;
      }
      const gain = ctx.createGain();
      gain.gain.value = 0;
      node.connect(gain);
      gain.connect(ctx.destination);
      source.start();
      gains[channel.id] = gain;
    }
    // A slow swell on the rain, so it does not sound like a stuck hiss.
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 0.15;
    depth.gain.value = 0.04;
    lfo.connect(depth);
    depth.connect(gains.rain.gain);
    lfo.start();
    return { ctx, gains };
  }

  function apply(smoothing = SMOOTHING_S) {
    if (!graph) return;
    for (const channel of CHANNELS) {
      const target = state.playing ? (channel.peak * state.volumes[channel.id]) / 100 : 0;
      graph.gains[channel.id].gain.setTargetAtTime(target, graph.ctx.currentTime, smoothing);
    }
  }

  function save() {
    if (!sub) return;
    try {
      localStorage.setItem(storageKey(sub), JSON.stringify(state.volumes));
      localStorage.setItem(fadeKey(sub), String(state.fadeAtBreak));
    } catch {
      // Storage can be blocked. The mix still works for this visit.
    }
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot: () => state,
    /** Load this person's saved volumes. Does nothing when already loaded for them. */
    use(person: string) {
      if (sub === person) return;
      sub = person;
      let raw: string | null = null;
      let fade: string | null = null;
      try {
        raw = localStorage.getItem(storageKey(person));
        fade = localStorage.getItem(fadeKey(person));
      } catch {
        // Blocked storage: defaults.
      }
      publish({ volumes: parseVolumes(raw), fadeAtBreak: fade !== "false" });
      apply();
    },
    /** Must run inside a click or key handler. */
    toggle() {
      if (!graph) {
        graph = build();
        if (!graph) return publish({ unsupported: true });
      }
      if (graph.ctx.state === "suspended") void graph.ctx.resume();
      publish({ playing: !state.playing });
      apply();
    },
    setVolume(id: ChannelId, value: number) {
      publish({ volumes: { ...state.volumes, [id]: clampVolume(value, 0) } });
      apply();
      save();
    },
    setFadeAtBreak(value: boolean) {
      publish({ fadeAtBreak: value });
      save();
    },
    /** A slow fade to silence, for the end of a focus block. Playing again is the person's call. */
    fadeOut() {
      if (!state.playing) return;
      publish({ playing: false });
      apply(FADE_OUT_S / 3);
    },
  };
}

export const ambient = createEngine();

const subscribe = (listener: () => void) => ambient.subscribe(listener);
const snapshot = () => ambient.snapshot();

export const useAmbient = () => useSyncExternalStore(subscribe, snapshot);
