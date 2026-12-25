import type { GameId } from "@plaza/contracts";
import "./game-icon.css";
import { useId, type ReactNode } from "react";

/** The daily games, the Daily SAP and the lounge's Pipa Dash. */
export type IconGame = GameId | "daily-sap" | "pipa-dash";

/** A plate's light and dark colour, and the ink the drawing stands on. */
const PLATE: Record<IconGame, readonly [light: string, dark: string, ink: string]> = {
  "kata-pipa": ["#3fc47c", "#14784a", "#07351f"],
  "sambung-pipa": ["#46a9f2", "#1560b0", "#07284e"],
  "group-up": ["#a988f0", "#5f3bb8", "#26124f"],
  "spec-match": ["#7f93ad", "#3c4c64", "#141d2b"],
  "rack-run": ["#ffb43d", "#d9730d", "#4a2203"],
  "fitting-fit": ["#35c4bd", "#0b7478", "#03292d"],
  "whats-that-part": ["#f276ae", "#b32a72", "#3d0a28"],
  "pipe-sort": ["#d99a62", "#8d4f22", "#331805"],
  "daily-sap": ["#6b86f5", "#2f3fb5", "#0d1450"],
  "pipa-dash": ["#ff6b5e", "#bf1f26", "#4a060a"],
};

/** What a drawing is made of: `steel` and `gold` are filled shapes, `ink` cuts into them. */
type Kit = { steel: string; gold: string; ink: string };

const round = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Each drawing on a 48 x 48 plate. Few, thick parts: it has to say its game at 24 pixels. */
const DRAWING: Record<IconGame, (kit: Kit) => ReactNode> = {
  // Two letter tiles, the front one stamped with a K.
  "kata-pipa": ({ steel, gold, ink }) => (
    <>
      <rect x="22" y="8" width="18" height="18" rx="3.5" fill={gold} transform="rotate(10 31 17)" />
      <rect x="8" y="14" width="26" height="26" rx="5" fill={steel} />
      <path d="M16.5 20V34M26.5 20L17.5 27.5L26.5 34" stroke={ink} strokeWidth="4.2" {...round} fill="none" />
    </>
  ),
  // One bend of flanged pipe, and the drop that has to get through.
  "sambung-pipa": ({ steel, gold, ink }) => (
    <>
      <path d="M8 15H20C27 15 28 19 28 24S29 33 36 33H40" stroke={steel} strokeWidth="9" fill="none" />
      <path d="M8 15H20C27 15 28 19 28 24S29 33 36 33H40" stroke={ink} strokeWidth="2" fill="none" opacity=".35" />
      <rect x="6" y="8.5" width="5" height="13" rx="1.6" fill={steel} />
      <rect x="37" y="26.5" width="5" height="13" rx="1.6" fill={steel} />
      <path d="M14 27C17.5 31.5 19 33.8 19 36A5 5 0 0 1 9 36C9 33.8 10.5 31.5 14 27Z" fill={gold} />
    </>
  ),
  // Four that belong together.
  "group-up": ({ steel, gold, ink }) => (
    <>
      <path d="M13 13H35V35H13Z" stroke={ink} strokeWidth="3" fill="none" opacity=".45" />
      <rect x="8" y="8" width="14.5" height="14.5" rx="4" fill={steel} />
      <rect x="25.5" y="8" width="14.5" height="14.5" rx="4" fill={steel} />
      <rect x="8" y="25.5" width="14.5" height="14.5" rx="4" fill={steel} />
      <rect x="25.5" y="25.5" width="14.5" height="14.5" rx="4" fill={gold} />
    </>
  ),
  // The customer's sheet on its clipboard, ticked.
  "spec-match": ({ steel, gold, ink }) => (
    <>
      <rect x="10" y="10" width="24" height="31" rx="4" fill={steel} />
      <rect x="16" y="6" width="12" height="8" rx="2.5" fill={ink} />
      <path d="M15.5 20H28.5M15.5 26.5H23" stroke={ink} strokeWidth="3.2" {...round} opacity=".7" />
      <path d="M21.5 33.5L27.5 39.5L40 25.5" stroke={ink} strokeWidth="9" {...round} fill="none" />
      <path d="M21.5 33.5L27.5 39.5L40 25.5" stroke={gold} strokeWidth="5" {...round} fill="none" />
    </>
  ),
  // A forklift with its load up.
  "rack-run": ({ steel, gold, ink }) => (
    <>
      <path d="M9 22H16V12H26L29 23V34H7V25Q7 22 9 22Z" fill={steel} strokeLinejoin="round" />
      <path d="M19.5 15.5H23.7L25.6 23H19.5Z" fill={ink} />
      <path d="M32 9V35H42" stroke={steel} strokeWidth="3.6" {...round} fill="none" />
      <rect x="34.5" y="22" width="8" height="10" rx="1.6" fill={gold} />
      <circle cx="13" cy="35.5" r="5" fill={ink} />
      <circle cx="25.5" cy="35.5" r="5" fill={ink} />
      <circle cx="13" cy="35.5" r="1.9" fill={steel} />
      <circle cx="25.5" cy="35.5" r="1.9" fill={steel} />
    </>
  ),
  // A tee on its way into the open bin.
  "fitting-fit": ({ steel, gold, ink }) => (
    <>
      <path d="M13 7H35V16H28.5V24H19.5V16H13Z" fill={gold} strokeLinejoin="round" />
      <path
        d="M6.5 24H14L17 30H31L34 24H41.5L38.6 38Q38 41 35 41H13Q10 41 9.4 38Z"
        fill={steel}
        strokeLinejoin="round"
      />
      <path d="M18 35.5H30" stroke={ink} strokeWidth="3" {...round} opacity=".6" />
    </>
  ),
  // A glass over something with no name yet.
  "whats-that-part": ({ steel, gold, ink }) => (
    <>
      <path d="M31 31L39.5 39.5" stroke={gold} strokeWidth="7" {...round} />
      <circle cx="21" cy="21" r="14" fill={steel} />
      <circle cx="21" cy="21" r="9.6" fill={ink} />
      <path
        d="M17.6 18.6A3.5 3.5 0 1 1 22.4 21.6Q21 22.3 21 23.8"
        stroke={steel}
        strokeWidth="2.8"
        {...round}
        fill="none"
      />
      <circle cx="21" cy="27.4" r="1.7" fill={steel} />
    </>
  ),
  // Three pipes, end on, in their cradle.
  "pipe-sort": ({ steel, gold, ink }) => (
    <>
      <path d="M6 28V40H42V28" stroke={ink} strokeWidth="4" {...round} fill="none" opacity=".75" />
      <circle cx="24" cy="14.5" r="8.5" fill={gold} />
      <circle cx="24" cy="14.5" r="4" fill={ink} />
      <circle cx="15" cy="29.5" r="8.5" fill={steel} />
      <circle cx="15" cy="29.5" r="4" fill={ink} />
      <circle cx="33" cy="29.5" r="8.5" fill={steel} />
      <circle cx="33" cy="29.5" r="4" fill={ink} />
    </>
  ),
  // A screen waiting for the next step.
  "daily-sap": ({ steel, gold, ink }) => (
    <>
      <path d="M19 34H29V38H33V41.5H15V38H19Z" fill={steel} />
      <rect x="6" y="8" width="36" height="27" rx="4.5" fill={steel} />
      <rect x="10" y="12" width="28" height="19" rx="2" fill={ink} />
      <path d="M15 16.5L20.5 21.5L15 26.5" stroke={steel} strokeWidth="3.4" {...round} fill="none" />
      <path d="M24.5 26.5H32.5" stroke={gold} strokeWidth="3.6" {...round} />
    </>
  ),
  // The elbow, in the middle of a jump.
  "pipa-dash": ({ steel, gold, ink }) => (
    <>
      <path d="M22 9V15Q22 25 32 25H38" stroke={steel} strokeWidth="11" fill="none" />
      <rect x="14.5" y="6" width="15" height="5.5" rx="1.8" fill={steel} />
      <rect x="35.5" y="17.5" width="5.5" height="15" rx="1.8" fill={steel} />
      <circle cx="27" cy="19" r="1.9" fill={ink} />
      <path d="M6 18H11.5M5 25.5H15M9 33H19" stroke={gold} strokeWidth="3.6" {...round} />
      <path d="M12 41H36" stroke={ink} strokeWidth="3" {...round} opacity=".55" />
    </>
  ),
};

/**
 * A game's own sign: a lit plate in the game's colour with a drawing in steel and one gold part, a small cousin of the
 * emblems on the item packs. Decorative: the game's name always stands beside it. Size it with `className`.
 */
export function GameIcon({ game, className }: { game: IconGame; className?: string }) {
  // With the game in it: Space mounts Plaza in several roots, and each counts its ids from the start.
  const id = `${useId().replaceAll(":", "")}${game}`;
  const [light, dark, ink] = PLATE[game];
  const draw = DRAWING[game];
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className} data-game-icon={game}>
      <defs>
        <linearGradient id={`${id}p`} x2="0" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${id}s`} gradientUnits="userSpaceOnUse" x1="0" y1="6" x2="0" y2="42">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".55" stopColor="#eaf0f5" />
          <stop offset="1" stopColor="#c3cedb" />
        </linearGradient>
        <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" y1="6" x2="0" y2="42">
          <stop offset="0" stopColor="#ffe9a0" />
          <stop offset="1" stopColor="#ffbe2e" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill={`url(#${id}p)`} />
      <rect x="1" y="1" width="46" height="46" rx="11" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="2" />
      {/* The drawing's own shadow on the plate, then the drawing. */}
      <g transform="translate(0 1.8)" opacity=".45">
        {draw({ steel: ink, gold: ink, ink })}
      </g>
      {draw({ steel: `url(#${id}s)`, gold: `url(#${id}g)`, ink })}
    </svg>
  );
}
