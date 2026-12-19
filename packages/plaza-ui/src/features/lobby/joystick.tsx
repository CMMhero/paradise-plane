import { useRef, useState } from "react";
import { joystickVector, type Point } from "./lobby-state";

const SIZE = 104;
const RADIUS = SIZE / 2;

/**
 * A thumb stick for touch screens, over the room's bottom-left corner. It writes its direction
 * into `joy`; the canvas reads it every frame. Keyboard and screen-reader users walk with the
 * canvas's keys instead, so the stick is hidden from them.
 */
/** `bottom` keeps it above the action bar (a CSS length). */
export function Joystick({ joy, bottom }: { joy: Point; bottom: string }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState<Point>({ x: 0, y: 0 });

  const update = (clientX: number, clientY: number) => {
    const rect = base.current?.getBoundingClientRect();
    if (!rect) return;
    const vector = joystickVector({ x: rect.left + RADIUS, y: rect.top + RADIUS }, { x: clientX, y: clientY }, RADIUS);
    joy.x = vector.x;
    joy.y = vector.y;
    setKnob({ x: vector.x * RADIUS * 0.6, y: vector.y * RADIUS * 0.6 });
  };
  const release = () => {
    joy.x = 0;
    joy.y = 0;
    setKnob({ x: 0, y: 0 });
  };

  return (
    <div
      ref={base}
      aria-hidden
      className="absolute left-3 z-10 grid touch-none place-items-center rounded-full border border-subtle bg-surface-1/60"
      style={{ width: SIZE, height: SIZE, bottom }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        update(event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) update(event.clientX, event.clientY);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <span
        className="size-11 rounded-full bg-accent-primary shadow-overlay-100"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  );
}
