import type { CSSProperties, ReactNode } from "react";
import "./how-to.css";

/**
 * The parts the guides' pictures are drawn from, on a plate of 120 by 72. Flat and few, in the colors the
 * games themselves use for right, close and wrong, so a picture reads as the game it explains.
 */
export const RIGHT = "#2f9e58";
export const CLOSE = "#d9941a";
export const WRONG = "#7b8794";
const RED = "var(--bg-accent-primary)";
const PLAIN = "var(--bg-surface-1)";
const INK = "var(--txt-primary)";
const STEEL = "#8fa0b3";

export const Plate = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 120 72" className="pz-how" aria-hidden>
    {children}
  </svg>
);

type TileProps = { x: number; y: number; w?: number; h?: number; text?: string; fill?: string; size?: number };
export const Tile = ({ x, y, w = 18, h = 18, text = "", fill, size = 11 }: TileProps) => (
  <g>
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx="4"
      fill={fill ?? PLAIN}
      stroke={fill ? "none" : STEEL}
      strokeWidth="1.5"
    />
    <text x={x + w / 2} y={y + h / 2 + 0.6} fontSize={size} fill={fill ? "#fff" : INK}>
      {text}
    </text>
  </g>
);

/** A finger or the mouse pressing here. */
export const Tap = ({ x, y }: { x: number; y: number }) => (
  <g>
    <circle className="pz-how-tap" cx={x} cy={y} r="8" fill={RED} opacity=".4" />
    <circle cx={x} cy={y} r="4" fill={RED} stroke="#fff" strokeWidth="1.5" />
  </g>
);

/** What moves from (dx, dy) away to its place, over and over. */
export const Move = ({ dx, dy, children }: { dx: number; dy: number; children: ReactNode }) => (
  <g className="pz-how-move" style={{ "--dx": `${dx}px`, "--dy": `${dy}px` } as CSSProperties}>
    {children}
  </g>
);
export const Late = ({ children }: { children: ReactNode }) => <g className="pz-how-late">{children}</g>;

export const Arrow = ({ d }: { d: string }) => (
  <path d={d} stroke={RED} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
);
export const Tick = ({ x, y }: { x: number; y: number }) => (
  <g>
    <circle cx={x} cy={y} r="8" fill={RIGHT} />
    <path
      d={`M${x - 3.6} ${y}l2.6 2.8 4.8-5.6`}
      stroke="#fff"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  </g>
);
export const Cross = ({ x, y }: { x: number; y: number }) => (
  <g>
    <circle cx={x} cy={y} r="8" fill={RED} />
    <path d={`M${x - 3} ${y - 3}l6 6m0-6l-6 6`} stroke="#fff" strokeWidth="2.2" strokeLinecap="round" fill="none" />
  </g>
);

/** A pipe through a square: its openings by side. */
export const Pipe = ({ x, y, d, turn = false }: { x: number; y: number; d: string; turn?: boolean }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width="26" height="26" rx="4" fill={PLAIN} />
    <g className={turn ? "pz-how-turn" : undefined}>
      <rect width="26" height="26" fill="none" />
      <path d={d} stroke={STEEL} strokeWidth="8" fill="none" />
      <path d={d} stroke="#3a8fd6" strokeWidth="3.6" fill="none" />
    </g>
  </g>
);
/** The end of a pipe: size and wall. */
export const Ring = ({ x, y, r, wall = 4 }: { x: number; y: number; r: number; wall?: number }) => (
  <circle cx={x} cy={y} r={r - wall / 2} stroke={STEEL} strokeWidth={wall} fill="none" />
);
/** A pallet with two rings on it. */
export const Pallet = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width="22" height="22" rx="2" fill="#c4955d" />
    <Ring x={6.5} y={11} r={5} wall={3} />
    <Ring x={15.5} y={11} r={5} wall={3} />
  </g>
);
export const Bin = ({ x, y, w = 40, h = 28, text }: { x: number; y: number; w?: number; h?: number; text: string }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx="4" fill="none" stroke={STEEL} strokeWidth="2" strokeDasharray="4 3" />
    <text x={x + w / 2} y={y + h - 6} fontSize="8" fill={INK}>
      {text}
    </text>
  </g>
);
export const Label = ({
  x,
  y,
  text,
  size = 9,
  fill = INK,
}: {
  x: number;
  y: number;
  text: string;
  size?: number;
  fill?: string;
}) => (
  <text x={x} y={y} fontSize={size} fill={fill}>
    {text}
  </text>
);
/** A sheet of paper with lines, or a screen. */
export const Sheet = ({ x, y, w, h, lines }: { x: number; y: number; w: number; h: number; lines: number }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx="4" fill={PLAIN} stroke={STEEL} strokeWidth="1.5" />
    {Array.from({ length: lines }, (_, i) => (
      <path
        key={i}
        d={`M${x + 6} ${y + 9 + i * 8}h${(w - 12) * (i % 2 ? 0.6 : 1)}`}
        stroke={STEEL}
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity=".6"
      />
    ))}
  </g>
);
