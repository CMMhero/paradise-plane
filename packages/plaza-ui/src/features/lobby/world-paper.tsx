import { DOODLE_COLOURS } from "@plaza/contracts";
import { facesAway } from "./desk-side";
import { PanelPaper } from "./panel-paper";
import { paperKey, paperSheet } from "./paper-store";
import { rgba, shade } from "./room-art-kit";
import { onCanvas } from "./wardrobe";
import type { ObjectHandler } from "./world-objects";
import { playFrame } from "./world-play";

/**
 * The paper stacks (v2.36): the live top sheet and the handler that opens the scratch panel.
 * Placements are in contracts `lobby-paper.ts`, the still art in room-art-paper.ts, the memory in
 * paper-store.ts. Everything here is local: nothing is sent, and only you see the scribble.
 */

const PAPER = "#fbfaf4";

/** Counts stacks drawn, for the cost guard's tests. */
export const paperStats = { drawn: 0 };

/**
 * The top sheet of a stack: blank, or with the scribble of what is on your sheet right now (grey
 * text lines if you typed, a coloured squiggle if you drew). The store drops a sheet untouched past
 * its idle limit, so the scribble fades away on its own.
 */
export const drawPaperStack: NonNullable<ObjectHandler["draw"]> = (ctx, o) => {
  if (typeof ctx.getTransform === "function" && !onCanvas(ctx.getTransform(), o, ctx.canvas)) return;
  paperStats.drawn++;
  const sheet = paperSheet(paperKey(playFrame()?.room.id ?? "", o.id), Date.now());
  const x = o.x + 1;
  const y = o.y + 0.6;
  const w = o.w - 2.6;
  const h = o.h - 2.4;
  ctx.fillStyle = PAPER;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = rgba(shade(PAPER, -0.35), 0.5);
  ctx.lineWidth = 0.3;
  ctx.strokeRect(x, y, w, h);
  if (!sheet) return;
  ctx.save();
  if (facesAway(o)) {
    // Written for the sitter, who faces us.
    ctx.translate(x * 2 + w, y * 2 + h);
    ctx.rotate(Math.PI);
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (sheet.text.trim()) {
    ctx.strokeStyle = "rgba(40,50,70,0.55)";
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const ly = y + 1.8 + (i * (h - 3)) / 2.2;
      ctx.moveTo(x + 1.2, ly);
      ctx.lineTo(x + w - 1.2 - (i === 2 ? w * 0.35 : 0), ly);
    }
    ctx.stroke();
  }
  const pen = [...sheet.strokes].reverse().find((stroke) => stroke.c !== 0);
  if (pen) {
    ctx.strokeStyle = DOODLE_COLOURS[pen.c] ?? "#c81e2c";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x + 1.2, y + h - 2);
    ctx.bezierCurveTo(x + w * 0.3, y + 0.8, x + w * 0.45, y + h, x + w * 0.65, y + h * 0.35);
    ctx.bezierCurveTo(x + w * 0.75, y + h * 0.1, x + w * 0.85, y + h * 0.8, x + w - 1.2, y + h * 0.4);
    ctx.stroke();
  }
  ctx.restore();
};

export function paperHandlers() {
  return {
    "prop:paperstack": { verb: () => "Use scratch paper", Panel: PanelPaper, draw: drawPaperStack },
  } satisfies Record<string, ObjectHandler>;
}
