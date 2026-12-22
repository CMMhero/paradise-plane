import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { joystickVector, type Point } from "./lobby-state";
import type { JoystickLayout } from "./touch-layout";

/**
 * A thumb stick for touch screens, over the room's bottom-left corner. It reports its direction
 * (each axis -1 to 1, zero on release) through `onSteer`; the canvas reads it every frame. Keyboard and screen-reader users walk with the
 * canvas's keys instead, so the stick is hidden from them.
 *
 * It follows one finger only (the first that lands on it, held by pointer capture), so a second
 * finger on the room pinches to zoom while this one keeps steering. `layout` (see touch-layout.ts)
 * sizes and places it.
 */
export function Joystick({ onSteer, layout }: { onSteer: (vector: Point) => void; layout: JoystickLayout }) {
  const base = useRef<HTMLDivElement>(null);
  const finger = useRef<number | null>(null);
  const [knob, setKnob] = useState<Point>({ x: 0, y: 0 });
  const radius = layout.size / 2;
  // Taken away mid-drag (a sheet opened over the room): the character must not keep walking.
  const steer = useRef(onSteer);
  useLayoutEffect(() => {
    steer.current = onSteer;
  });
  useEffect(() => () => steer.current({ x: 0, y: 0 }), []);

  const update = (clientX: number, clientY: number) => {
    const rect = base.current?.getBoundingClientRect();
    if (!rect) return;
    const vector = joystickVector({ x: rect.left + radius, y: rect.top + radius }, { x: clientX, y: clientY }, radius);
    onSteer({ x: vector.x, y: vector.y });
    const reach = radius - layout.knob / 2;
    setKnob({ x: vector.x * reach, y: vector.y * reach });
  };
  const release = (pointerId: number) => {
    if (finger.current !== pointerId) return;
    finger.current = null;
    onSteer({ x: 0, y: 0 });
    setKnob({ x: 0, y: 0 });
  };

  return (
    <div
      ref={base}
      aria-hidden
      data-lobby-joystick
      className="absolute z-10 grid touch-none place-items-center rounded-full bg-surface-1/60 shadow-raised-100 select-none"
      style={{ width: layout.size, height: layout.size, left: layout.css.left, bottom: layout.css.bottom }}
      onPointerDown={(event) => {
        if (finger.current !== null) return;
        finger.current = event.pointerId;
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // A pointer the browser no longer knows: moves over the stick still steer.
        }
        update(event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (event.pointerId === finger.current) update(event.clientX, event.clientY);
      }}
      onPointerUp={(event) => release(event.pointerId)}
      onPointerCancel={(event) => release(event.pointerId)}
      onLostPointerCapture={(event) => release(event.pointerId)}
    >
      <span
        className="rounded-full bg-accent-primary shadow-overlay-100"
        style={{ width: layout.knob, height: layout.knob, transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  );
}
