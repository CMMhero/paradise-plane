import type { LobbyChatBubble } from "@plaza/contracts";

/**
 * The colours of the chat bubble styles, once for both ways they are drawn: over heads on the lobby
 * canvas (`features/lobby/bubble-styles.ts`) and as HTML in chats (`chat-bubble.tsx`, which hands them
 * to `cosmetics-bubbles.css` as variables). A bubble keeps its own colours in light and dark mode.
 */
export type BubbleColours = {
  ink: string;
  /** Every colour words can sit on, the main one first (4.5:1 against `ink`, tested). */
  paper: readonly string[];
  edge: string;
  /** Trim that never carries words. */
  trim: readonly string[];
};

export const BUBBLE_PALETTE: Record<LobbyChatBubble, BubbleColours> = {
  classic: { ink: "#171717", paper: ["#ffffff"], edge: "#bfbfbf", trim: [] },
  dark: { ink: "#f3f5fa", paper: ["#1e2230"], edge: "#5b6484", trim: [] },
  /** Its paper and edge come from the owner's own colour (`tintOf`). */
  tint: { ink: "#1b1a22", paper: [], edge: "", trim: [] },
  sticky: { ink: "#3a2f0a", paper: ["#ffe873"], edge: "#dcb52c", trim: ["#f6d84f", "#e2453c", "#ff9b8f"] },
  wood: { ink: "#2a1505", paper: ["#d9a366", "#cf9656", "#b87d41"], edge: "#5c3515", trim: ["#a56b35", "#5b5f69"] },
  cloud: { ink: "#26324a", paper: ["#ffffff"], edge: "#9db4d6", trim: [] },
  comic: { ink: "#141414", paper: ["#ffffff", "#ffe14d"], edge: "#141414", trim: ["#e8392f"] },
  blueprint: { ink: "#f2f8ff", paper: ["#1d4b97", "#3965ac"], edge: "#e6f1ff", trim: ["#a9c8f2"] },
  pixel: { ink: "#1b1b28", paper: ["#ffffff"], edge: "#1b1b28", trim: ["#b8bfe6"] },
  terminal: { ink: "#6dff9b", paper: ["#0c1410"], edge: "#3f7d57", trim: ["#2b3a32", "#ff6159", "#ffbd2e", "#28c941"] },
  steel: { ink: "#141c26", paper: ["#d3dae2", "#c3ccd6", "#aeb8c4"], edge: "#5a6675", trim: ["#e6ebf0"] },
  neon: { ink: "#fff0fb", paper: ["#1a1030"], edge: "#ff4fbd", trim: ["#ff3fb4", "#35e0ff", "#ffe3f5"] },
  wave: { ink: "#06283d", paper: ["#f0fbff", "#a5e0f7", "#74c9ee"], edge: "#1f7fb3", trim: ["#ffffff"] },
  sakura: { ink: "#571b34", paper: ["#fff3f7", "#fcd0de"], edge: "#e987a8", trim: ["#f59ab8", "#ffe08a", "#7a4a3a"] },
  aurora: {
    ink: "#f4fcff",
    paper: ["#0f1636", "#1d5f63", "#3f3283", "#6a2f7c"],
    edge: "#7df5c9",
    trim: ["#c08bff", "#cfe9ff", "#0b1029"],
  },
  gold: { ink: "#3a2402", paper: ["#ffe9a3", "#efc55a", "#e2b143"], edge: "#8a5a12", trim: ["#a87420", "#fffbe6"] },
};

/** `hex` moved `amount` toward white (positive: a share of the way) or black. */
const toward = (hex: string, target: number, amount: number) => {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(c + (target - c) * amount);
  return `#${((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, "0")}`;
};
const HEX = /^#[0-9a-f]{6}$/i;
const tints = new Map<string, { paper: string; edge: string }>();
/** The `tint` style's paper and edge: the owner's colour, light enough for dark ink whatever it is. */
export function tintOf(colour: string): { paper: string; edge: string } {
  const own = HEX.test(colour) ? colour : "#94a3b8";
  let tint = tints.get(own);
  if (!tint) tints.set(own, (tint = { paper: toward(own, 255, 0.7), edge: toward(own, 0, 0.08) }));
  return tint;
}

/** The colours `style` is drawn in for someone whose body colour is `colour`. */
export function bubbleColours(style: LobbyChatBubble, colour: string): BubbleColours {
  if (style !== "tint") return BUBBLE_PALETTE[style];
  const { paper, edge } = tintOf(colour);
  return { ...BUBBLE_PALETTE.tint, paper: [paper], edge };
}
