/** Synthesised pack sounds (WebAudio, no files), ported from the approved preview. Every call is safe without audio. */
let context: AudioContext | null = null;

function ac(): AudioContext {
  if (!context) {
    const Ctor =
      (typeof window !== "undefined" &&
        (window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)) ||
      undefined;
    if (!Ctor) throw new Error("no WebAudio");
    context = new Ctor();
  }
  return context;
}

/** Runs a sound and swallows a missing or blocked audio context: sound is a bonus, never a requirement. */
const safe =
  <Args extends unknown[]>(play: (...args: Args) => void) =>
  (...args: Args) => {
    try {
      play(...args);
    } catch {
      /* no audio */
    }
  };

/** Call from a pointer event so the browser lets the context run. */
export const unlockAudio = safe(() => void ac().resume());

function noise(sec: number) {
  const a = ac();
  const buffer = a.createBuffer(1, Math.max(1, Math.floor(a.sampleRate * sec)), a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = a.createBufferSource();
  source.buffer = buffer;
  return source;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", volume = 0.15) {
  const a = ac();
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

export const rip = safe((amount: number = 1, dur: number = 0.5) => {
  const a = ac();
  const t = a.currentTime;
  const source = noise(dur);
  const band = a.createBiquadFilter();
  const gain = a.createGain();
  band.type = "bandpass";
  band.frequency.value = 2600;
  band.Q.value = 0.7;
  gain.gain.setValueAtTime(0, t);
  for (let i = 0; i < dur * 60; i++)
    gain.gain.setValueAtTime((Math.random() < 0.55 ? Math.random() * 0.5 : 0.04) * amount, t + i / 60);
  gain.gain.linearRampToValueAtTime(0, t + dur);
  source.connect(band).connect(gain).connect(a.destination);
  source.start(t);
});

export const crackle = safe(() => {
  const a = ac();
  const t = a.currentTime;
  const source = noise(0.04);
  const high = a.createBiquadFilter();
  const gain = a.createGain();
  high.type = "highpass";
  high.frequency.value = 3000;
  gain.gain.setValueAtTime(0.18, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
  source.connect(high).connect(gain).connect(a.destination);
  source.start(t);
});

export const whoosh = safe((up: boolean = true) => {
  const a = ac();
  const t = a.currentTime;
  const source = noise(0.35);
  const band = a.createBiquadFilter();
  const gain = a.createGain();
  band.type = "bandpass";
  band.Q.value = 1.2;
  band.frequency.setValueAtTime(up ? 400 : 1800, t);
  band.frequency.exponentialRampToValueAtTime(up ? 2200 : 300, t + 0.3);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.35, t + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.33);
  source.connect(band).connect(gain).connect(a.destination);
  source.start(t);
});

/** The reveal chime: `level` 0 (rare) up to 3 (mythic), bigger each step. */
export const chime = safe((level: number) => {
  const a = ac();
  const t = a.currentTime;
  const scale = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093];
  const n = [3, 4, 5, 7, 7, 7][level] ?? 3;
  for (let i = 0; i < n; i++) {
    tone(scale[i]!, t + i * 0.07, 0.9, "triangle", 0.12);
    tone(scale[i]! * 2, t + i * 0.07, 0.5, "sine", 0.04);
  }
  if (level >= 2) {
    for (const f of [261.63, 329.63, 392, 523.25]) tone(f, t + n * 0.07, 2.2, "sine", 0.07);
    for (let i = 0; i < 14; i++) tone(2000 + Math.random() * 3000, t + 0.3 + i * 0.06, 0.25, "sine", 0.025);
  }
  if (level >= 3) for (const f of [196, 246.94, 293.66, 392]) tone(f, t + n * 0.07 + 0.1, 3, "sawtooth", 0.02);
});

export const riser = safe((sec: number) => {
  const a = ac();
  const t = a.currentTime;
  const osc = a.createOscillator();
  const gain = a.createGain();
  const source = noise(sec);
  const band = a.createBiquadFilter();
  const noiseGain = a.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(110, t);
  osc.frequency.exponentialRampToValueAtTime(880, t + sec);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.05, t + sec * 0.9);
  gain.gain.linearRampToValueAtTime(0, t + sec);
  band.type = "bandpass";
  band.frequency.setValueAtTime(300, t);
  band.frequency.exponentialRampToValueAtTime(5000, t + sec);
  noiseGain.gain.setValueAtTime(0, t);
  noiseGain.gain.linearRampToValueAtTime(0.18, t + sec);
  osc.connect(gain).connect(a.destination);
  source.connect(band).connect(noiseGain).connect(a.destination);
  osc.start(t);
  osc.stop(t + sec);
  source.start(t);
});

export const thump = safe(() => {
  const a = ac();
  const t = a.currentTime;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.frequency.setValueAtTime(160, t);
  osc.frequency.exponentialRampToValueAtTime(50, t + 0.2);
  gain.gain.setValueAtTime(0.4, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + 0.3);
});
