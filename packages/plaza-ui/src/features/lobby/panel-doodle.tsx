import { DOODLE_COLOURS, DOODLE_MAX_POINTS, DOODLE_WIDTHS, type DoodleStroke } from "@plaza/contracts";
import { Eraser } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { BOARD_H, BOARD_W, createStrokeSender, paintStrokes, splitStroke, toGrid } from "./doodle-board";
import { addDoodleStroke, clearDoodle, useDoodleStrokes } from "./doodle-store";
import type { ObjectPanelProps } from "./world-objects";
import { sendPlay } from "./world-play";

/**
 * The lounge's shared drawing board. You draw with the pointer on a 0..DOODLE_GRID grid; each stroke
 * (a long drag is cut into several) is added to the local store at once and sent to the room,
 * through a small queue that stays under the server's burst and per-second limits. Other people's
 * strokes arrive from the session into the same store. No text travels.
 */

const sameCell = (p: readonly number[], x: number, y: number) => p[p.length - 2] === x && p[p.length - 1] === y;

export function DoodlePanel({ object }: ObjectPanelProps) {
  const strokes = useDoodleStrokes(object.id);
  const [pen, setPen] = useState(1);
  const [width, setWidth] = useState(1);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<number[] | null>(null);
  // The drag already sent pieces: what is left may be just the joining point.
  const continued = useRef(false);
  const sender = useRef<ReturnType<typeof createStrokeSender> | null>(null);
  sender.current ??= createStrokeSender((stroke) => sendPlay({ kind: "doodle", object: object.id, stroke }));

  const repaint = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const live = drag.current && drag.current.length > 0 ? [{ c: pen, w: width, p: drag.current } as DoodleStroke] : [];
    paintStrokes(ctx, [...strokes, ...live], canvas.width, canvas.height);
  };
  useEffect(repaint);

  const commit = (stroke: DoodleStroke) => {
    addDoodleStroke(object.id, stroke);
    sender.current!.push(stroke);
  };
  const flushDrag = (keepLast: boolean) => {
    const points = drag.current;
    if (!points || points.length === 0) return;
    if (!keepLast && continued.current && points.length <= 2) {
      drag.current = null;
      continued.current = false;
      return;
    }
    continued.current = keepLast;
    for (const stroke of splitStroke(points, pen, width)) commit(stroke);
    drag.current = keepLast ? points.slice(-2) : null;
  };
  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const { x, y } = toGrid(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
    drag.current = [x, y];
    continued.current = false;
    repaint();
  };
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const points = drag.current;
    if (!points) return;
    const { x, y } = toGrid(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
    if (sameCell(points, x, y)) return;
    points.push(x, y);
    // A long drag goes out piece by piece, so others see it while you draw.
    if (points.length / 2 >= DOODLE_MAX_POINTS) flushDrag(true);
    repaint();
  };
  const up = () => {
    flushDrag(false);
  };
  const clear = () => {
    drag.current = null;
    sender.current!.drop();
    clearDoodle(object.id);
    sendPlay({ kind: "doodle_clear", object: object.id });
  };

  return (
    <div data-lobby-app className="flex flex-col gap-3 p-4">
      <canvas
        ref={canvasRef}
        width={BOARD_W * 4}
        height={BOARD_H * 4}
        role="img"
        aria-label="Drawing board"
        className="w-full touch-none rounded-lg border border-strong bg-white"
        style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}` }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pens">
        {DOODLE_COLOURS.map((colour, i) => (
          <Button
            variant="ghost"
            key={colour}
            type="button"
            aria-label={i === 0 ? "Eraser" : `Pen ${colour}`}
            aria-pressed={pen === i}
            onClick={() => setPen(i)}
            style={{ background: colour }}
            className={cn(
              "flex size-8 items-center justify-center rounded-full border border-strong p-0 hover:opacity-90 max-sm:size-10",
              pen === i && "ring-3 ring-accent-strong/60",
            )}
          >
            {i === 0 ? <Eraser aria-hidden className="size-4 text-tertiary" /> : null}
          </Button>
        ))}
        <span className="mx-1 h-6 w-px bg-layer-2" aria-hidden />
        {DOODLE_WIDTHS.map((w, i) => (
          <Button
            variant="ghost"
            key={w}
            type="button"
            aria-label={`Width ${i + 1}`}
            aria-pressed={width === i}
            onClick={() => setWidth(i)}
            className={cn(
              "flex size-8 items-center justify-center rounded-full bg-layer-2 p-0 max-sm:size-10",
              width === i && "ring-3 ring-accent-strong/60",
            )}
          >
            <span className="rounded-full bg-layer-3" style={{ width: 4 + i * 4, height: 4 + i * 4 }} />
          </Button>
        ))}
        <Button variant="outline" size="sm" className="ml-auto" onClick={clear}>
          Clear
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// The board in the room
// ---------------------------------------------------------------------------------------------
