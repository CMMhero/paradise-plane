import type { PipeLook } from "@plaza/contracts";
import { useId } from "react";

const BAND_COLOR: Record<PipeLook["bands"][number], string> = {
  green: "#3fae4a",
  red: "#d8392b",
  brown: "#7a4a24",
  white: "#ffffff",
  purple: "#7b4bb0",
  silver: "#9fb0bd",
  orange: "#f08a1c",
};

/** A letter on each band, for people who do not tell the colours apart. */
const BAND_LETTER: Record<PipeLook["bands"][number], string> = {
  green: "G",
  red: "R",
  brown: "Br",
  white: "W",
  purple: "Pu",
  silver: "S",
  orange: "O",
};

/** Body shades from top edge to bottom edge: mill varnish and pickled stainless. */
const SKIN = {
  black: ["#2a3037", "#6d7781", "#444c55", "#262b31", "#14171b"],
  bright: ["#8d979f", "#f3f6f8", "#c3cbd1", "#8f99a1", "#5e676e"],
} as const;
const STOPS = [0, 0.24, 0.5, 0.8, 1];

function Shades({ id, finish, vertical = true }: { id: string; finish: PipeLook["finish"]; vertical?: boolean }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={vertical ? "0" : "1"} y2="1">
      {SKIN[finish].map((color, i) => (
        <stop key={color} offset={STOPS[i]} stopColor={color} />
      ))}
    </linearGradient>
  );
}

/**
 * Looking into the pipe. The ring is true to the numbers: bore and wall keep the ratio of `od` and
 * `wall`. `radius` is the outside on a 100-unit square.
 */
export function PipeEnd({ look, radius }: { look: PipeLook; radius: number }) {
  const id = useId().replaceAll(":", "");
  const bore = radius * (1 - (2 * look.wall) / look.od);
  // Resting on the same line whatever the size, like pipes on a rack.
  const cx = 45;
  const cy = 93 - radius;
  const back = { x: cx + 11, y: cy - 8 };
  const length = Math.hypot(11, 8);
  const nx = (8 / length) * radius;
  const ny = (11 / length) * radius;
  return (
    <svg viewBox="0 0 100 100" className="size-full" aria-hidden>
      <defs>
        <Shades id={`${id}b`} finish={look.finish} vertical={false} />
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2f5f7" />
          <stop offset="0.45" stopColor="#b4bdc4" />
          <stop offset="0.6" stopColor="#dde3e7" />
          <stop offset="1" stopColor="#8b959d" />
        </linearGradient>
        <radialGradient id={`${id}h`} cx="0.62" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#07090b" />
          <stop offset="0.55" stopColor="#15191d" />
          <stop offset="1" stopColor="#4a535b" />
        </radialGradient>
      </defs>
      <ellipse cx={cx + 5} cy={94} rx={radius * 0.95 + 5} ry={3} fill="#0b0f13" opacity={0.28} />
      <circle cx={back.x} cy={back.y} r={radius} fill={`url(#${id}b)`} />
      <path
        d={`M${cx - nx} ${cy - ny}L${back.x - nx} ${back.y - ny}L${back.x + nx} ${back.y + ny}L${cx + nx} ${cy + ny}Z`}
        fill={`url(#${id}b)`}
      />
      <circle cx={cx} cy={cy} r={radius} fill={`url(#${id}f)`} stroke="#2b3138" strokeWidth={0.9} />
      <circle cx={cx} cy={cy} r={bore} fill={`url(#${id}h)`} stroke="#39424a" strokeWidth={0.8} />
      <path
        d={`M${cx - bore * 0.82} ${cy + bore * 0.36}A${bore * 0.9} ${bore * 0.9} 0 0 0 ${cx + bore * 0.5} ${cy + bore * 0.74}`}
        fill="none"
        stroke="#9fb0bd"
        strokeWidth={Math.max(0.8, bore * 0.07)}
        strokeLinecap="round"
        opacity={0.45}
      />
    </svg>
  );
}

const TOP = 9;
const BOTTOM = 55;
const MID = (TOP + BOTTOM) / 2;
const RY = (BOTTOM - TOP) / 2;
const RX = 8;
const RIGHT = 168;
/** A line round the pipe at `x`, curved like its end. */
const around = (x: number, ry = RY) => `M${x} ${MID - ry}A${RX} ${ry} 0 0 1 ${x} ${MID + ry}`;
const band = (x: number, width: number, ry = RY) =>
  `M${x} ${MID - ry}A${RX} ${ry} 0 0 1 ${x} ${MID + ry}H${x + width}A${RX} ${ry} 0 0 0 ${x + width} ${MID - ry}Z`;

/** The prepared end, from the face at x = 14 to where the full body starts. */
function End({ look, id }: { look: PipeLook; id: string }) {
  const wall = Math.min(0.42, (2 * look.wall) / look.od + (look.end === "plain" ? 0 : 0.06));
  const face = look.end === "bevel" ? RY * (1 - wall * 0.72) : look.end === "thread" ? RY * 0.87 : RY;
  const bore = RY * (1 - wall);
  const start = look.end === "bevel" ? 25 : look.end === "thread" ? 52 : 14;
  return (
    <>
      {start > 14 && (
        <path
          d={`M14 ${MID - face}L${start} ${MID - RY}A${RX} ${RY} 0 0 1 ${start} ${MID + RY}L14 ${MID + face}Z`}
          fill={`url(#${id}m)`}
        />
      )}
      {look.end === "thread" &&
        Array.from({ length: 11 }, (_, i) => {
          const x = 17 + i * 3.1;
          const ry = face + ((RY - face) * (x - 14)) / (start - 14);
          return <path key={x} d={around(x, ry + 0.8)} fill="none" stroke="#3a424a" strokeWidth={1.1} />;
        })}
      {look.end === "groove" && (
        <>
          <path d={band(32, 8, RY - 2.6)} fill="#0e1114" />
          <path d={band(32, 8, RY - 3)} fill={`url(#${id}m)`} opacity={0.75} />
          <path d={around(32)} fill="none" stroke="#0c0f12" strokeWidth={1.2} />
          <path d={around(40)} fill="none" stroke="#aeb8c0" strokeWidth={0.8} opacity={0.8} />
        </>
      )}
      <ellipse
        cx={14}
        cy={MID}
        rx={RX * (face / RY)}
        ry={face}
        fill={`url(#${id}c)`}
        stroke="#2b3138"
        strokeWidth={0.8}
      />
      <ellipse cx={14} cy={MID} rx={RX * (bore / RY)} ry={bore} fill="#101418" stroke="#39424a" strokeWidth={0.7} />
      <path
        d={`M${14 - RX * (bore / RY) * 0.7} ${MID + bore * 0.6}A${RX * (bore / RY)} ${bore} 0 0 0 14 ${MID + bore * 0.94}`}
        fill="none"
        stroke="#8fa0ad"
        strokeWidth={1.4}
        opacity={0.5}
      />
    </>
  );
}

function Seam({ kind }: { kind: PipeLook["seam"] }) {
  if (kind === "none") return null;
  if (kind === "erw") {
    // A trimmed bead: a faint heat-tinted strip with a hairline in it.
    return (
      <>
        <path d={`M20 25.4H${RIGHT}`} stroke="#8fa6bb" strokeWidth={3.4} opacity={0.32} />
        <path d={`M20 25.4H${RIGHT}`} stroke="#1a1f25" strokeWidth={0.9} />
      </>
    );
  }
  if (kind === "lsaw") return <Bead path={`M20 25.4H${RIGHT}`} />;
  return (
    <>
      {[34, 74, 114, 154].map((x) => (
        <Bead key={x} path={`M${x} ${BOTTOM}C${x + 13} ${BOTTOM - 8} ${x + 24} ${MID + 6} ${x + 30} ${TOP}`} />
      ))}
    </>
  );
}
/** A raised weld bead with the ripples a welding head leaves. */
const Bead = ({ path }: { path: string }) => (
  <g fill="none">
    <path d={path} stroke="#0d1013" strokeWidth={6} opacity={0.55} transform="translate(0 1.2)" />
    <path d={path} stroke="#9aa4ad" strokeWidth={4.6} />
    <path d={path} stroke="#5d6770" strokeWidth={4.6} strokeDasharray="0.9 1.5" />
    <path d={path} stroke="#e4eaee" strokeWidth={1} opacity={0.75} transform="translate(0 -1.2)" />
  </g>
);

/** Lying on the rack with the near end to the left, running out of the picture on the right. */
export function PipeSide({ look }: { look: PipeLook }) {
  const id = useId().replaceAll(":", "");
  const bodyStart = look.end === "bevel" ? 25 : look.end === "thread" ? 52 : 14;
  return (
    <svg viewBox="0 0 168 64" className="size-full" aria-hidden>
      <defs>
        <Shades id={`${id}b`} finish={look.finish} />
        <Shades id={`${id}m`} finish="bright" />
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eef2f4" />
          <stop offset="1" stopColor="#97a1a9" />
        </linearGradient>
        <clipPath id={`${id}k`}>
          <path d={`${around(bodyStart)}H${RIGHT}V${TOP}Z`} />
        </clipPath>
      </defs>
      <ellipse cx={90} cy={58} rx={82} ry={3.4} fill="#0b0f13" opacity={0.26} />
      <g clipPath={`url(#${id}k)`}>
        <rect x={bodyStart} y={TOP} width={RIGHT} height={BOTTOM - TOP} fill={`url(#${id}b)`} />
        <Seam kind={look.seam} />
        {look.bands.map((color, i) => (
          <path key={i} d={band(72 + i * 26, 16)} fill={BAND_COLOR[color]} />
        ))}
        {look.bands.length > 0 && (
          <rect x={bodyStart} y={TOP} width={RIGHT} height={BOTTOM - TOP} fill={`url(#${id}b)`} opacity={0.2} />
        )}
        {look.bands.map((color, i) => (
          <text
            key={i}
            x={72 + i * 26 + 15.5}
            y={MID + 3}
            fontSize={8.5}
            fontWeight={800}
            textAnchor="middle"
            fill={color === "white" || color === "silver" || color === "orange" ? "#1b2229" : "#fff"}
          >
            {BAND_LETTER[color]}
          </text>
        ))}
      </g>
      <End look={look} id={id} />
      {look.stencil && (
        <text
          x={36}
          y={MID + 3.5}
          fontSize={11.5}
          fontWeight={700}
          fontFamily="ui-monospace, Menlo, Consolas, monospace"
          textLength={Math.min(124, look.stencil.length * 7.6)}
          lengthAdjust="spacingAndGlyphs"
          fill={look.finish === "black" ? "#f3f1e8" : "#16191d"}
        >
          {look.stencil}
        </text>
      )}
    </svg>
  );
}
