import type { ItemPackKind } from "@plaza/contracts";
import { useId } from "react";
import { EMBLEM_SHAPES } from "./item-emblem-shapes";

/** Each pack's dark ink and the two ends of its tinted metal. */
const TONES: Record<ItemPackKind, { ink: string; tint: readonly [string, string] }> = {
  wardrobe: { ink: "#3d0a28", tint: ["#f7a8cd", "#c9558f"] },
  gadget: { ink: "#03292d", tint: ["#9fe9ea", "#3fa9ad"] },
  style: { ink: "#4a2203", tint: ["#ffd9a0", "#c9731a"] },
};

/**
 * An item pack's sign, forged into the hub of its card back: a winged collar on a hanger (Wardrobe), a winged
 * lightning gear (Gadget), a winged portrait with a star and a ribbon (Style). The light comes from the upper left, as
 * on the ring: every metal part has a lit half, a shaded half and a bright edge, over a seat pressed into the disc.
 */
export function ItemEmblem({ kind, className }: { kind: ItemPackKind; className?: string }) {
  // With the kind in it: Space mounts Plaza in several roots, and each counts its ids from the start.
  const id = `${useId().replaceAll(":", "")}${kind}`;
  const { ink, tint } = TONES[kind];
  const parts = EMBLEM_SHAPES[kind];
  const metals: Record<"m" | "t" | "d" | "g", readonly (readonly [number, string])[]> = {
    m: [
      [0, "#ffffff"],
      [0.42, "#e3e9f1"],
      [0.55, "#aab5c4"],
      [1, "#eef2f7"],
    ],
    t: [
      [0, tint[0]],
      [1, tint[1]],
    ],
    d: [
      [0, "#12060c"],
      [1, ink],
    ],
    g: [
      [0, "#fff2b8"],
      [0.5, "#ffc93c"],
      [1, "#d98a0c"],
    ],
  };
  const whole = parts.map(([, d]) => d).join("");
  return (
    <svg viewBox="-6 -9 112 118" aria-hidden className={className} data-emblem={kind} strokeLinejoin="round">
      <defs>
        {Object.entries(metals).map(([name, stops]) => (
          <linearGradient key={name} id={id + name} gradientUnits="userSpaceOnUse" x1="50" y1="0" x2="50" y2="100">
            {stops.map(([offset, color]) => (
              <stop key={offset} offset={offset} stopColor={color} />
            ))}
          </linearGradient>
        ))}
        <clipPath id={`${id}r`}>
          <path d="M50-9H109V109H50Z" />
        </clipPath>
      </defs>
      {/* The seat: light catches its lower lip. */}
      <path d={whole} fill="#fff" stroke="#fff" strokeWidth="7" opacity="0.42" transform="translate(0 1.9)" />
      <path d={whole} fill={ink} stroke={ink} strokeWidth="7" />
      {parts.map(([name, d]) =>
        name === "d" ? (
          <path key={d} d={d} fill={`url(#${id}d)`} stroke="#fff" strokeOpacity="0.55" strokeWidth="0.9" />
        ) : (
          <g key={d}>
            <path d={d} fill={ink} stroke={ink} strokeWidth="3.6" />
            <path d={d} fill={`url(#${id}${name})`} />
            <path d={d} fill={ink} fillOpacity={name === "m" ? 0.2 : 0.16} clipPath={`url(#${id}r)`} />
            <path d={d} fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.3" />
          </g>
        ),
      )}
    </svg>
  );
}
