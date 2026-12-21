import {
  DOODLE_COLOURS,
  DOODLE_MAX_POINTS,
  DOODLE_WIDTHS,
  PAPER_IDLE_MS,
  PAPER_TEXT_MAX,
  type DoodleStroke,
} from "@plaza/contracts";
import { Eraser, PencilLine, Type } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "../../components/ui/button";
import { Textarea } from "../../components/ui/textarea";
import { cn } from "../../lib/utils";
import { BOARD_H, BOARD_W, paintStrokes, splitStroke, toGrid } from "./doodle-board";
import { addPaperStroke, clearPaper, paperKey, setPaperText, usePaperSheet } from "./paper-store";
import type { ObjectPanelProps } from "./world-objects";

/**
 * A paper stack's panel: one sheet you can type on or draw on. It reuses the doodle board's
 * drawing code (`toGrid`, `splitStroke`, `paintStrokes`, the same colours, widths and stroke cap).
 * Unlike the board, nothing goes to the room: strokes and text go only to paper-store.ts, in this
 * browser's memory. The panel says so.
 */

/** Pens: the eraser (colour 0, the paper itself) and the three inks offered here. */
const PENS = [0, 1, 2, 3] as const;
const PEN_NAMES = ["Eraser", "Black pen", "Red pen", "Blue pen"] as const;

const sameCell = (p: readonly number[], x: number, y: number) => p[p.length - 2] === x && p[p.length - 1] === y;

export const PAPER_NOTE = `Scratch paper, cleared when you leave. Only you can see it, and it is wiped after ${PAPER_IDLE_MS / 60_000} minutes untouched.`;

export function PanelPaper({ object, room }: ObjectPanelProps) {
  const key = paperKey(room.id, object.id);
  const sheet = usePaperSheet(key);
  const [mode, setMode] = useState<"type" | "draw">("type");
  const [pen, setPen] = useState<(typeof PENS)[number]>(1);
  const [width, setWidth] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<number[] | null>(null);
  const continued = useRef(false);

  const strokes = sheet?.strokes;
  const repaint = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const live = drag.current && drag.current.length > 0 ? [{ c: pen, w: width, p: drag.current } as DoodleStroke] : [];
    paintStrokes(ctx, [...(strokes ?? []), ...live], canvas.width, canvas.height);
  };
  useEffect(repaint);

  const flushDrag = (keepLast: boolean) => {
    const points = drag.current;
    if (!points || points.length === 0) return;
    if (!keepLast && continued.current && points.length <= 2) {
      drag.current = null;
      continued.current = false;
      return;
    }
    continued.current = keepLast;
    for (const stroke of splitStroke(points, pen, width)) addPaperStroke(key, stroke);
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
    // A long drag is committed piece by piece, like on the board, so a stroke never outgrows the cap.
    if (points.length / 2 >= DOODLE_MAX_POINTS) flushDrag(true);
    repaint();
  };
  const up = () => flushDrag(false);
  const clear = () => {
    drag.current = null;
    clearPaper(key);
  };

  return (
    <div data-lobby-app className="flex flex-col gap-3 p-4">
      <p className="text-12 text-secondary">{PAPER_NOTE}</p>
      <div className="flex items-center gap-2" role="group" aria-label="Paper mode">
        <Button
          type="button"
          size="sm"
          variant={mode === "type" ? "default" : "outline"}
          aria-pressed={mode === "type"}
          onClick={() => setMode("type")}
        >
          <Type aria-hidden /> Type
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "draw" ? "default" : "outline"}
          aria-pressed={mode === "draw"}
          onClick={() => setMode("draw")}
        >
          <PencilLine aria-hidden /> Draw
        </Button>
        <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={clear}>
          Clear
        </Button>
      </div>
      {mode === "type" ? (
        <Textarea
          aria-label="Scratch paper"
          className="min-h-48 resize-y bg-[#fbfaf4] p-3 text-[#1f2937]"
          placeholder="Jot something down…"
          maxLength={PAPER_TEXT_MAX}
          value={sheet?.text ?? ""}
          onChange={(event) => setPaperText(key, event.target.value)}
        />
      ) : (
        <>
          <canvas
            ref={canvasRef}
            width={BOARD_W * 4}
            height={BOARD_H * 4}
            role="img"
            aria-label="Scratch paper drawing"
            className="w-full touch-none rounded-lg border border-strong bg-[#fbfaf4]"
            style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}` }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          />
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pens">
            {PENS.map((i) => (
              <Button
                variant="ghost"
                key={i}
                type="button"
                aria-label={PEN_NAMES[i]}
                aria-pressed={pen === i}
                onClick={() => setPen(i)}
                style={{ background: DOODLE_COLOURS[i] }}
                className={cn(
                  "flex size-8 items-center justify-center rounded-full border border-strong p-0 hover:opacity-90 max-sm:size-10",
                  pen === i && "ring-3 ring-accent-strong/60",
                )}
              >
                {i === 0 ? <Eraser aria-hidden className="size-4 text-tertiary" /> : null}
              </Button>
            ))}
            <span className="mx-1 h-6 w-px bg-layer-2" aria-hidden />
            {DOODLE_WIDTHS.slice(0, 2).map((w, i) => (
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
          </div>
        </>
      )}
    </div>
  );
}
