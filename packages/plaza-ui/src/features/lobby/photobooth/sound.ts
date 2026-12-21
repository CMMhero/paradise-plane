let audio: AudioContext | null = null;

const MUTE_KEY = "plaza:photobooth:muted";

export function loadMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // Only a convenience.
  }
}

/** One short beep, or a burst of noise for the shutter. Quiet on purpose; never throws. */
export function playBoothSound(kind: "tick" | "shutter" | "ready"): void {
  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audio ??= new Ctor();
    const ctx = audio;
    if (ctx.state === "suspended") void ctx.resume();
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    if (kind === "shutter") {
      const length = Math.floor(ctx.sampleRate * 0.12);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      gain.gain.value = 0.25;
      source.connect(gain);
      source.start(t);
      return;
    }
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = kind === "tick" ? 880 : 1320;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (kind === "tick" ? 0.16 : 0.3));
    osc.connect(gain);
    osc.start(t);
    osc.stop(t + 0.35);
  } catch {
    // No audio is not an error.
  }
}
