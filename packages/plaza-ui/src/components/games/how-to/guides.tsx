import { GAME_LOSS_XP, GAME_PAY_RULE, GOLF_PAR_TOTAL, PART_HINT_COST, type GameId } from "@plaza/contracts";
import type { ReactNode } from "react";
import type { IconGame } from "../game-icon";
import {
  Arrow,
  Bin,
  CLOSE,
  Cross,
  Label,
  Late,
  Move,
  Pallet,
  Pipe,
  Plate,
  RIGHT,
  Ring,
  Sheet,
  Tap,
  Tick,
  Tile,
  WRONG,
} from "./pictures";

/** Every game with a guide: the daily games, the Daily SAP, Pipa Dash in the lounge and the golf on the roof. */
export type GuideGame = IconGame | "mini-golf";

export type Guide = {
  title: string;
  /** The goal, in one sentence. */
  goal: string;
  steps: readonly { picture: ReactNode; text: string }[];
  controls: { mouse: string; touch: string; keys: string };
  /** How a play is scored and what it pays. */
  points: string;
  streak: string;
  tip: string;
  /** Raise it when the game changes so much that people who know it need the guide again. */
  edition?: number;
};

const pay = (game: GameId) => `${GAME_PAY_RULE[game]} ${GAME_LOSS_XP} XP for finishing without a win.`;
const DAILY_STREAK = "Win on days in a row for a game streak. Any finished game also keeps your work-day streak going.";

export const GUIDES: Record<GuideGame, Guide> = {
  "kata-pipa": {
    title: "Kata Pipa",
    goal: "Guess today's five-letter word in six tries.",
    steps: [
      {
        text: "Type a word of five letters and send it.",
        picture: (
          <Plate>
            {[..."FLOWS"].map((letter, i) => (
              <Tile key={i} x={9 + i * 21} y={14} text={letter} />
            ))}
            <Tile x={36} y={44} w={48} text="ENTER" size={9} />
            <Tap x={78} y={56} />
          </Plate>
        ),
      },
      {
        text: "Green is right. Amber is in the word, but somewhere else. Gray is not in it.",
        picture: (
          <Plate>
            {[..."FLOWS"].map((letter, i) => (
              <Tile key={i} x={9 + i * 21} y={27} text={letter} fill={[RIGHT, WRONG, CLOSE, WRONG, WRONG][i]!} />
            ))}
          </Plate>
        ),
      },
      {
        text: "Use what you learned in the next word, until every letter is green.",
        picture: (
          <Plate>
            {[..."FLOWS"].map((_, i) => (
              <Tile key={i} x={9 + i * 21} y={10} fill={[RIGHT, WRONG, CLOSE, WRONG, WRONG][i]!} />
            ))}
            <Late>
              {[..."FORCE"].map((letter, i) => (
                <Tile key={i} x={9 + i * 21} y={36} text={letter} fill={RIGHT} />
              ))}
            </Late>
          </Plate>
        ),
      },
    ],
    controls: { mouse: "Click the letters.", touch: "Tap the letters.", keys: "Type, Backspace, Enter." },
    points: pay("kata-pipa"),
    streak: DAILY_STREAK,
    tip: "Start with a word full of common letters, such as A, E, R and T.",
  },
  "sambung-pipa": {
    title: "Sambung Pipa",
    goal: "Turn the pipes until water runs from the tank to the valve.",
    steps: [
      {
        text: "Press a tile to turn it a quarter.",
        picture: (
          <Plate>
            <Pipe x={47} y={23} d="M0 13H13V26" turn />
            <Tap x={68} y={44} />
          </Plate>
        ),
      },
      {
        text: "Join the tank on the left to the valve on the right.",
        picture: (
          <Plate>
            <rect x="4" y="16" width="12" height="40" rx="3" fill="#3a8fd6" />
            <Pipe x={18} y={23} d="M0 13H26" />
            <Pipe x={46} y={23} d="M0 13H26" turn />
            <Pipe x={74} y={23} d="M0 13H26" />
            <circle cx="109" cy="36" r="7" fill="#d9372c" />
          </Plate>
        ),
      },
      {
        text: "The game ends when the water arrives. Fewer turns are better.",
        picture: (
          <Plate>
            <Label x={36} y={30} text="7" size={24} />
            <Label x={36} y={52} text="turns" />
            <Label x={82} y={30} text="7" size={24} fill={RIGHT} />
            <Label x={82} y={52} text="par" />
          </Plate>
        ),
      },
    ],
    controls: { mouse: "Click a tile.", touch: "Tap a tile.", keys: "Arrow keys to a tile, Space turns it." },
    points: pay("sambung-pipa"),
    streak: DAILY_STREAK,
    tip: "Look for the way first and turn after: tiles off the way can stay as they are.",
  },
  "group-up": {
    title: "Group Up",
    goal: "Sort sixteen words into four groups of four that belong together.",
    steps: [
      {
        text: "Pick four words you think belong together.",
        picture: (
          <Plate>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <Tile key={i} x={8 + (i % 4) * 27} y={12 + Math.floor(i / 4) * 26} w={23} h={20} />
            ))}
            {[0, 2, 5, 7].map((i) => (
              <Tick key={i} x={19.5 + (i % 4) * 27} y={22 + Math.floor(i / 4) * 26} />
            ))}
          </Plate>
        ),
      },
      {
        text: "A right group moves up with its color, from easy yellow to hard purple.",
        picture: (
          <Plate>
            {["#d9b01a", "#2f9e58", "#3a7fd6", "#8a55c8"].map((fill, i) => (
              <rect key={fill} x="10" y={8 + i * 14.5} width="100" height="12" rx="3" fill={fill} />
            ))}
          </Plate>
        ),
      },
      {
        text: "A wrong guess costs a mistake. One away means three of your four are right.",
        picture: (
          <Plate>
            {[0, 1, 2].map((i) => (
              <Tick key={i} x={22 + i * 25} y={28} />
            ))}
            <Cross x={97} y={28} />
            <Label x={60} y={54} text="One away" size={11} />
          </Plate>
        ),
      },
    ],
    controls: {
      mouse: "Click four words, then Submit.",
      touch: "Tap four words, then Submit.",
      keys: "Tab to a word, Space picks it.",
    },
    points: pay("group-up"),
    streak: DAILY_STREAK,
    tip: "If five words fit a group, leave it and look for another group first.",
  },
  "spec-match": {
    title: "Spec Match",
    goal: "Customers write inquiries their own way. Translate each into our clean item line.",
    edition: 2,
    steps: [
      {
        text: "Read the message. Early ones light up the words to look at.",
        picture: (
          <Plate>
            <rect x="8" y="16" width="104" height="40" rx="8" fill="var(--bg-surface-1)" />
            <rect x="42" y="27" width="40" height="18" rx="4" fill="var(--bg-accent-primary)" opacity=".2" />
            <Label x={25} y={36} text="need" />
            <Label x={62} y={36} text="60.3 OD" />
            <Label x={98} y={36} text="CS" />
          </Plate>
        ),
      },
      {
        text: "Pick what it means, one piece at a time: item, size, material, class or wall, end.",
        picture: (
          <Plate>
            <Tile x={8} y={12} w={50} h={22} text="NPS 1" size={10} />
            <Tile x={62} y={12} w={50} h={22} text="NPS 2" size={10} />
            <Tile x={8} y={38} w={50} h={22} text="NPS 3" size={10} />
            <Tile x={62} y={38} w={50} h={22} text="NPS 4" size={10} />
            <Tap x={104} y={28} />
          </Plate>
        ),
      },
      {
        text: "A wrong pick is a slip. It tells you why, and you go on.",
        picture: (
          <Plate>
            <Cross x={22} y={22} />
            <Label x={74} y={22} text="NPS 3" size={11} />
            <Late>
              <Tick x={22} y={50} />
              <Label x={74} y={46} text="60.3 mm is the" size={8} />
              <Label x={74} y={56} text="outside of NPS 2" size={8} />
            </Late>
          </Plate>
        ),
      },
      {
        text: "At the end: are two ways of writing the same thing? All right takes one slip back.",
        picture: (
          <Plate>
            <Tile x={8} y={25} w={40} h={22} text="DN 50" size={10} />
            <Label x={60} y={36} text="=" size={16} />
            <Tile x={72} y={25} w={40} h={22} text='2"' size={11} />
          </Plate>
        ),
      },
    ],
    controls: { mouse: "Click a tile.", touch: "Tap a tile.", keys: "1 to 4 picks a tile, Enter goes on." },
    points: `You cannot lose, only slip. ${GAME_PAY_RULE["spec-match"]}`,
    streak: DAILY_STREAK,
    tip: "Stuck? The lookup card has every size, wall and grade. Opening it costs one slip, once.",
  },
  "fitting-fit": {
    title: "Fitting Fit",
    goal: "Put twelve parts in the bins they belong to.",
    steps: [
      {
        text: "Read the question at the top. It changes every day.",
        picture: (
          <Plate>
            <Sheet x={12} y={14} w={96} h={44} lines={4} />
          </Plate>
        ),
      },
      {
        text: "Drag a part to its bin, or pick the part and then the bin.",
        picture: (
          <Plate>
            <Bin x={62} y={30} w={50} h={34} text="Flanges" />
            <Move dx={-60} dy={-14}>
              <Ring x={87} y={43} r={10} wall={5} />
              <Tap x={93} y={49} />
            </Move>
          </Plate>
        ),
      },
      {
        text: "A right part stays and says why. Three mistakes end the game.",
        picture: (
          <Plate>
            <Tick x={34} y={36} />
            {[0, 1, 2].map((i) => (
              <circle
                key={i}
                cx={70 + i * 16}
                cy="36"
                r="5.5"
                fill={i < 2 ? "var(--txt-primary)" : "var(--border-strong)"}
              />
            ))}
          </Plate>
        ),
      },
    ],
    controls: {
      mouse: "Drag a part, or click it and then a bin.",
      touch: "Drag a part, or tap it and then a bin.",
      keys: "Tab to a part, Enter, Tab to a bin, Enter.",
    },
    points: pay("fitting-fit"),
    streak: DAILY_STREAK,
    tip: "Do the parts you are sure of first. The bins fill up and the rest gets easier.",
  },
  "pipe-sort": {
    title: "Pipe Sort",
    goal: "Read twelve pipes and put each on the rack it belongs to.",
    steps: [
      {
        text: "The conveyor brings a few pipes at a time. Look at the size, the wall and the marks.",
        picture: (
          <Plate>
            <path d="M6 56H114" stroke="var(--border-strong)" strokeWidth="4" strokeLinecap="round" />
            <Move dx={-70} dy={0}>
              <Ring x={92} y={39} r={15} wall={4} />
            </Move>
            <Ring x={56} y={43} r={11} wall={6} />
            <Ring x={24} y={45} r={9} wall={3} />
          </Plate>
        ),
      },
      {
        text: "Drag a pipe to its rack, or pick the pipe and then the rack.",
        picture: (
          <Plate>
            <Bin x={64} y={20} w={48} h={42} text="SCH 80" />
            <Move dx={-62} dy={8}>
              <Ring x={88} y={34} r={11} wall={6} />
              <Tap x={95} y={42} />
            </Move>
          </Plate>
        ),
      },
      {
        text: "Not sure? Open the chart. Three mistakes end the game.",
        picture: (
          <Plate>
            <Sheet x={14} y={10} w={56} h={52} lines={5} />
            <Label x={92} y={36} text="?" size={26} fill="var(--bg-accent-primary)" />
          </Plate>
        ),
      },
    ],
    controls: {
      mouse: "Drag a pipe, or click it and then a rack.",
      touch: "Drag a pipe, or tap it and then a rack.",
      keys: "Tab to a pipe, Enter, Tab to a rack, Enter.",
    },
    points: pay("pipe-sort"),
    streak: DAILY_STREAK,
    tip: "Two pipes of one size have the same outside. A higher schedule only makes the hole smaller.",
  },
  "whats-that-part": {
    title: "What's That Part?",
    goal: "Name five parts from a close-up, an outline or a blur.",
    steps: [
      {
        text: "Look at the picture. It shows only a bit of the part.",
        picture: (
          <Plate>
            <rect x="32" y="8" width="56" height="56" rx="8" fill="#26303c" />
            <Ring x={76} y={56} r={34} wall={14} />
          </Plate>
        ),
      },
      {
        text: "Pick its name. A wrong name costs points and shows a little more.",
        picture: (
          <Plate>
            {["Tee", "Cap", "Elbow", "Union"].map((name, i) => (
              <Tile
                key={name}
                x={8 + (i % 2) * 54}
                y={12 + Math.floor(i / 2) * 26}
                w={50}
                h={21}
                text={name}
                size={10}
              />
            ))}
            <Tap x={98} y={24} />
          </Plate>
        ),
      },
      {
        text: "Read what the part is for. A part you miss comes back another day.",
        picture: (
          <Plate>
            <Tick x={24} y={36} />
            <Sheet x={42} y={14} w={66} h={44} lines={4} />
          </Plate>
        ),
      },
    ],
    controls: {
      mouse: "Click a name or Hint.",
      touch: "Tap a name or Hint.",
      keys: "1 to 4 picks a name, H gives a hint.",
    },
    points: `Up to 4 points a part, 20 in all. A hint costs ${PART_HINT_COST} point. ${pay("whats-that-part")}`,
    streak: DAILY_STREAK,
    tip: "Look at the ends first: bolt holes, threads and bevels tell most parts apart.",
  },
  "rack-run": {
    title: "Rack Run",
    goal: "Send the forklift: every delivery to its bin, every order to the truck.",
    steps: [
      {
        text: "Pick a pallet and read its card.",
        picture: (
          <Plate>
            <Pallet x={22} y={25} />
            <Tap x={40} y={44} />
            <Sheet x={62} y={14} w={48} h={44} lines={4} />
          </Plate>
        ),
      },
      {
        text: "Pick the bay: the rack by its sign, the bay by its size, the level by weight.",
        picture: (
          <Plate>
            {[0, 1, 2].map((i) => (
              <Tile key={i} x={9 + i * 35} y={12} w={32} h={48} />
            ))}
            {['2"', '3"', '4"'].map((size, i) => (
              <Label key={size} x={25 + i * 35} y={52} text={size} />
            ))}
            <Move dx={-8} dy={30}>
              <Pallet x={49} y={18} />
            </Move>
          </Plate>
        ),
      },
      {
        text: "For an order, take the oldest lot to an OUT lane.",
        picture: (
          <Plate>
            <Label x={30} y={18} text="Feb 2025" />
            <Pallet x={19} y={28} />
            <Arrow d="M52 40h20m-7-7l7 7-7 7" />
            <Bin x={78} y={20} w={34} h={36} text="OUT" />
          </Plate>
        ),
      },
      {
        text: "Plan the next move while the truck drives. You can take a planned move back.",
        picture: (
          <Plate>
            {[1, 2, 3].map((n, i) => (
              <g key={n}>
                <circle cx={28 + i * 32} cy="36" r="12" fill={i === 0 ? "var(--bg-accent-primary)" : "#1f2933"} />
                <text x={28 + i * 32} y="37" fontSize="12" fill="#fff">
                  {n}
                </text>
              </g>
            ))}
          </Plate>
        ),
      },
    ],
    controls: {
      mouse: "Click a pallet, then its place. Or drag it.",
      touch: "Tap a pallet, then its place. Or drag it.",
      keys: "Arrow keys, Enter picks, Backspace takes a move back.",
    },
    points: pay("rack-run"),
    streak: DAILY_STREAK,
    tip: "A bin that is full may be the one an order empties. Send that order first.",
  },
  "daily-sap": {
    title: "Daily SAP",
    goal: "Four short questions about how we work in SAP, new every day.",
    steps: [
      {
        text: "Warm up with a question from your own area, then review one you missed before.",
        picture: (
          <Plate>
            <Sheet x={12} y={12} w={44} h={48} lines={4} />
            <Sheet x={64} y={12} w={44} h={48} lines={4} />
            <Tick x={102} y={56} />
          </Plate>
        ),
      },
      {
        text: "Find the mistake on a screen and point at it.",
        picture: (
          <Plate>
            <Sheet x={18} y={10} w={84} h={52} lines={5} />
            <rect
              x="22"
              y="31"
              width="52"
              height="11"
              rx="3"
              fill="none"
              stroke="var(--bg-accent-primary)"
              strokeWidth="2.5"
            />
            <Tap x={76} y={40} />
          </Plate>
        ),
      },
      {
        text: "Follow one request to its end, one decision at a time.",
        picture: (
          <Plate>
            <Tile x={8} y={27} w={24} text="PR" />
            <Arrow d="M35 36h9m-4-4l4 4-4 4" />
            <Tile x={48} y={27} w={24} text="PO" />
            <Arrow d="M75 36h9m-4-4l4 4-4 4" />
            <Late>
              <Tile x={88} y={27} w={24} text="GR" fill={RIGHT} />
            </Late>
          </Plate>
        ),
      },
    ],
    controls: {
      mouse: "Click an answer, then Check.",
      touch: "Tap an answer, then Check.",
      keys: "Tab to an answer, Space picks, Enter checks.",
    },
    points: "It pays no XP. A finished set counts for your work-day streak and for the SAP achievements.",
    streak: "Finish it on days in a row for its own streak. No answer can end the game.",
    tip: "Practice by track is below the game: as many questions as you like.",
  },
  "pipa-dash": {
    title: "Pipa Dash",
    goal: "Jump over the valves for as long as you can.",
    steps: [
      {
        text: "Your elbow runs by itself. Jump when a valve comes.",
        picture: (
          <Plate>
            <path d="M4 58H116" stroke="var(--border-strong)" strokeWidth="3" />
            <Move dx={-34} dy={22}>
              <rect x="62" y="16" width="16" height="16" rx="4" fill="#3fb68b" />
            </Move>
            <rect x="66" y="42" width="10" height="15" rx="2" fill="#e5533d" />
          </Plate>
        ),
      },
      {
        text: "It gets faster. Touch a valve and the run is over.",
        picture: (
          <Plate>
            <path d="M4 58H116" stroke="var(--border-strong)" strokeWidth="3" />
            <rect x="46" y="41" width="16" height="16" rx="4" fill="#3fb68b" />
            <rect x="60" y="42" width="10" height="15" rx="2" fill="#e5533d" />
            <Cross x={64} y={24} />
          </Plate>
        ),
      },
      {
        text: "Your best score is kept. Play as often as you like.",
        picture: (
          <Plate>
            <Label x={60} y={30} text="482" size={26} />
            <Label x={60} y={54} text="Best" size={11} />
          </Plate>
        ),
      },
    ],
    controls: { mouse: "Click the screen to jump.", touch: "Tap the screen to jump.", keys: "Space, arrow up or W." },
    points: "One point for every step of the way. It pays no XP: it is only for fun.",
    streak: "There is no streak here.",
    tip: "Jump a little late, not early: you land sooner for the next valve.",
  },
  "mini-golf": {
    title: "Mini golf",
    goal: "Three holes on the roof garden, in as few strokes as you can.",
    steps: [
      {
        text: "Drag back from anywhere, as with a slingshot. The line shows where the ball goes.",
        picture: (
          <Plate>
            <circle cx="42" cy="36" r="5" fill="#fff" stroke="#8fa0b3" strokeWidth="1.5" />
            <path d="M50 36H96" stroke={RIGHT} strokeWidth="3" strokeDasharray="1 7" strokeLinecap="round" />
            <Move dx={24} dy={0}>
              <Tap x={16} y={36} />
            </Move>
          </Plate>
        ),
      },
      {
        text: "Let go to putt. A longer drag is a harder putt.",
        picture: (
          <Plate>
            <Move dx={-58} dy={0}>
              <circle cx="86" cy="42" r="5" fill="#fff" stroke="#8fa0b3" strokeWidth="1.5" />
            </Move>
            <ellipse cx="100" cy="43" rx="8" ry="5" fill="#26303c" />
            <path d="M100 43V12l14 6-14 6" stroke="#d9372c" strokeWidth="2.5" fill="#d9372c" />
          </Plate>
        ),
      },
      {
        text: `Bounce off the rails, stay out of sand and water. Par is ${GOLF_PAR_TOTAL} for the round.`,
        picture: (
          <Plate>
            <path d="M10 10H110V62" stroke="#8a6a45" strokeWidth="5" fill="none" />
            <Arrow d="M22 56L64 16L98 50" />
            <ellipse cx="34" cy="26" rx="14" ry="7" fill="#4aa3df" />
          </Plate>
        ),
      },
    ],
    controls: {
      mouse: "Drag back and let go. Drag back to the start to cancel.",
      touch: "Drag back and let go. Drag back to the start to cancel.",
      keys: "Left and right aim, hold Space for power, R starts the hole again.",
    },
    points: "Fewer strokes is a better score. A finished round counts on the Mini golf board. It pays no XP.",
    streak: "There is no streak here.",
    tip: "A soft putt drops more easily than a hard one: a fast ball can jump over the cup.",
  },
};
