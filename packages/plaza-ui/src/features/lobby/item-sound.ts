/**
 * The sounds of the inventory items, synthesised (no files). One audio context, made on the first
 * sound; a browser that blocks or lacks audio plays nothing. Every sound takes `loud` 0..1: 1 for
 * what you play yourself, less for someone else's the farther away they are. The Inventory panel's
 * Sound button silences them all, kept in this browser.
 */

const MUTE_KEY = "plaza:items:muted";
/** Quiet on purpose: this is an office. */
const MASTER = 0.55;

let audio: AudioContext | null = null;
let muted: boolean | null = null;

export function itemsMuted(): boolean {
  if (muted === null) {
    try {
      muted = window.localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      return false;
    }
  }
  return muted;
}

export function setItemsMuted(next: boolean): void {
  muted = next;
  try {
    window.localStorage.setItem(MUTE_KEY, next ? "1" : "0");
  } catch {
    // Lasts the visit.
  }
}

/** Runs `play` with the context when sound is on and audible. Sound is a bonus, never a requirement. */
function withAudio(loud: number, play: (ctx: AudioContext, t: number) => void): void {
  if (loud <= 0.02 || itemsMuted()) return;
  try {
    if (!audio) {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      audio = new Ctor();
    }
    if (audio.state === "suspended") void audio.resume();
    // Blocked until this browser was touched: skip it, or everything missed would play at once.
    if (audio.state !== "running" && audio.currentTime > 0) return;
    play(audio, audio.currentTime);
  } catch {
    // No audio is not an error.
  }
}

/** One note: `from` sliding to `to` Hz over `dur` seconds, starting `delay` seconds from now. */
export function tone(
  loud: number,
  from: number,
  dur: number,
  {
    to = from,
    type = "sine",
    vol = 0.12,
    delay = 0,
  }: { to?: number; type?: OscillatorType; vol?: number; delay?: number } = {},
): void {
  withAudio(loud, (ctx, now) => {
    const t = now + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur * 0.8);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * loud * MASTER), t + Math.min(0.012, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  });
}

let hiss: AudioBuffer | null = null;
/** A burst of filtered noise around `freq` Hz: a pop, a rattle, a puff of air. */
export function burst(loud: number, freq: number, dur: number, vol = 0.12, { to = freq, q = 1, delay = 0 } = {}): void {
  withAudio(loud, (ctx, now) => {
    if (!hiss || hiss.sampleRate !== ctx.sampleRate) {
      hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const t = now + delay;
    const source = ctx.createBufferSource();
    const band = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = hiss;
    source.loop = true;
    band.type = "bandpass";
    band.Q.value = q;
    band.frequency.setValueAtTime(freq, t);
    if (to !== freq) band.frequency.exponentialRampToValueAtTime(to, t + dur);
    gain.gain.setValueAtTime(Math.max(0.0002, vol * loud * MASTER), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    source.connect(band).connect(gain).connect(ctx.destination);
    source.start(t, Math.random() * 0.8);
    source.stop(t + dur + 0.02);
  });
}

/** The rubber squeak: two rising chirps, `pitch` times higher. */
export function squeak(loud: number, pitch = 1): void {
  tone(loud, 900 * pitch, 0.1, { to: 1500 * pitch, type: "triangle", vol: 0.13 });
  tone(loud, 1100 * pitch, 0.1, { to: 1700 * pitch, type: "triangle", vol: 0.13, delay: 0.11 });
}
/** Two hard plastic balls meeting: `hard` 0..1. */
export function clack(loud: number, hard = 1): void {
  tone(loud, 1900 + hard * 500, 0.035, { to: 900, type: "square", vol: 0.05 + hard * 0.05 });
  burst(loud, 3200, 0.03, 0.12 + hard * 0.16, { q: 2 });
}
/** Steel on steel. */
export function click(loud: number, hard = 1): void {
  tone(loud, 3400, 0.12, { to: 3300, vol: 0.05 * hard });
  burst(loud, 5200, 0.02, 0.18 * hard, { q: 3 });
}
/** A bubble giving way. */
export function pop(loud: number, pitch = 1): void {
  tone(loud, 420 * pitch, 0.06, { to: 120 * pitch, vol: 0.2 });
  burst(loud, 1800 * pitch, 0.035, 0.22, { q: 0.8 });
}
/** Something soft landing: a hand, the floor. */
export function thud(loud: number, hard = 1): void {
  tone(loud, 170, 0.1, { to: 70, vol: 0.16 * hard });
  burst(loud, 420, 0.04, 0.1 * hard);
}
/** Air. */
export function whoosh(loud: number, dur = 0.3, vol = 0.08): void {
  burst(loud, 500, dur, vol, { to: 1700, q: 0.9 });
}
/** A struck bar or a bell: a fundamental and one bright partial. */
export function pluck(loud: number, freq: number, dur = 0.7, vol = 0.1): void {
  tone(loud, freq, dur, { type: "triangle", vol });
  tone(loud, freq * 2.76, dur * 0.4, { vol: vol * 0.3 });
}

/** Steps of a five-note scale from `base` Hz: anything played on it sounds like a tune. */
const PENTATONIC = [0, 2, 4, 7, 9];
export const noteOf = (step: number, base = 392): number =>
  base * 2 ** ((PENTATONIC[((step % 5) + 5) % 5]! + 12 * Math.floor(step / 5)) / 12);
