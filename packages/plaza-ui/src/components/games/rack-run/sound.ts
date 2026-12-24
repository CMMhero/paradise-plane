import { burst, click, itemsMuted, thud, tone } from "../../../features/lobby/item-sound";
import type { SessionEvent } from "./session";

/**
 * The truck's sounds, made on the spot like every other Plaza sound and silenced by the same setting
 * (`itemsMuted`). The motor is one running voice whose pitch follows the speed; the rest are short.
 */

type Motor = {
  context: AudioContext;
  low: OscillatorNode;
  high: OscillatorNode;
  pump: OscillatorNode;
  gain: GainNode;
  pumpGain: GainNode;
};

function startMotor(): Motor | null {
  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const context = new Ctor();
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    filter.connect(context.destination);
    const voice = (type: OscillatorType, hertz: number, gain: GainNode) => {
      const osc = context.createOscillator();
      osc.type = type;
      osc.frequency.value = hertz;
      osc.connect(gain);
      osc.start();
      return osc;
    };
    const gain = context.createGain();
    const pumpGain = context.createGain();
    gain.gain.value = 0;
    pumpGain.gain.value = 0;
    gain.connect(filter);
    pumpGain.connect(filter);
    return {
      context,
      low: voice("triangle", 62, gain),
      high: voice("sawtooth", 124, gain),
      pump: voice("sawtooth", 96, pumpGain),
      gain,
      pumpGain,
    };
  } catch {
    return null;
  }
}

export type TruckSound = {
  /** Call from a key press or a touch, so the browser lets it play. */
  wake: () => void;
  /** Every frame: speed 0 to 1, whether the mast moves, whether it backs up. */
  run: (now: number, speed: number, lifting: boolean, reversing: boolean) => void;
  play: (event: SessionEvent) => void;
  stop: () => void;
};

export function createTruckSound(): TruckSound {
  let motor: Motor | null = null;
  let tried = false;
  let beepAt = 0;
  return {
    wake() {
      if (itemsMuted()) return;
      if (!tried) {
        tried = true;
        motor = startMotor();
      }
      if (motor?.context.state === "suspended") void motor.context.resume().catch(() => undefined);
    },
    run(now, speed, lifting, reversing) {
      const muted = itemsMuted();
      if (reversing && !muted && now > beepAt) {
        beepAt = now + 780;
        tone(0.55, 1180, 0.26, { type: "triangle", vol: 0.05 });
      }
      if (!motor || motor.context.state !== "running") return;
      const t = motor.context.currentTime;
      motor.gain.gain.setTargetAtTime(muted || speed < 0.02 ? 0 : 0.012 + speed * 0.022, t, 0.09);
      motor.low.frequency.setTargetAtTime(58 + speed * 88, t, 0.08);
      motor.high.frequency.setTargetAtTime(118 + speed * 210, t, 0.08);
      motor.pumpGain.gain.setTargetAtTime(!muted && lifting ? 0.03 : 0, t, 0.05);
      motor.pump.frequency.setTargetAtTime(lifting ? 132 : 92, t, 0.12);
    },
    play(event) {
      if (event.type === "knock") {
        thud(1, 0.7 + event.hard * 0.5);
        burst(0.5 + event.hard * 0.5, 1500, 0.12, 0.1, { to: 500, q: 1.4 });
      } else if (event.type === "lift") {
        click(0.5, 0.6);
        burst(0.7, 700, 0.06, 0.1);
      } else if (event.type === "set") {
        thud(1, 0.9);
        burst(0.8, 950, 0.07, 0.12, { q: 1.6, delay: 0.05 });
      } else if (event.type === "level") click(0.35, 0.5);
      else if (event.type === "right") {
        tone(1, 659, 0.22, { type: "triangle", vol: 0.1 });
        tone(1, 988, 0.4, { type: "triangle", vol: 0.1, delay: 0.1 });
      } else {
        tone(1, 196, 0.2, { to: 172, type: "sawtooth", vol: 0.055 });
        tone(1, 147, 0.32, { to: 130, type: "sawtooth", vol: 0.055, delay: 0.17 });
      }
    },
    stop() {
      void motor?.context.close().catch(() => undefined);
      motor = null;
      tried = false;
    },
  };
}
