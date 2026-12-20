import { AVATAR_RADIUS, type LobbyAvatar } from "@plaza/contracts";
import { useId } from "react";

/**
 * A character's head as a small SVG, for lists. Matches the canvas drawing. A `photo` face draws
 * the profile picture over the initials, so a photo that fails to load leaves the initials.
 */
export function AvatarSwatch({
  avatar,
  initials,
  photo = null,
  size = 28,
}: {
  avatar: LobbyAvatar;
  initials: string;
  photo?: string | null;
  size?: number;
}) {
  const r = AVATAR_RADIUS;
  // A square viewBox, so the square width x height box never stretches or letterboxes the head.
  const box = (r + 2) * 2 + 6;
  const clip = useId();
  const lit = `${clip}-lit`;
  const showPhoto = avatar.face === "photo" && photo !== null;
  const ear = "rgba(0,0,0,0.18)";
  const drawn = avatar.face === "drawn";
  const head = avatar.skin ?? avatar.color;
  const eye = "#1b1612";
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-box / 2} ${-r - 8} ${box} ${box}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
      className="shrink-0"
    >
      {avatar.shape === "cat" &&
        [-1, 1].map((side) => (
          <path
            key={side}
            d={`M${side * r * 0.95} ${-r * 0.2} L${side * r * 0.75} ${-r * 1.35} L${side * r * 0.2} ${-r * 0.85} Z`}
            fill={head}
            stroke={ear}
          />
        ))}
      {avatar.shape === "bear" &&
        [-1, 1].map((side) => (
          <circle key={side} cx={side * r * 0.72} cy={-r * 0.78} r={r * 0.38} fill={head} stroke={ear} />
        ))}
      {avatar.shape === "bunny" &&
        [-1, 1].map((side) => (
          <ellipse key={side} cx={side * r * 0.42} cy={-r * 1.2} rx={r * 0.24} ry={r * 0.55} fill={head} stroke={ear} />
        ))}
      {avatar.shape === "blob" ? (
        <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={r * 0.6} fill={head} />
      ) : (
        <circle r={r} fill={head} />
      )}
      {/* The canvas head's light: brighter high on the left, deeper toward the rim. */}
      <defs>
        <radialGradient id={lit} cx="0.32" cy="0.28" r="0.85">
          <stop offset="0" stopColor="#fff" stopOpacity={0.3} />
          <stop offset="0.5" stopColor="#fff" stopOpacity={0} />
          <stop offset="1" stopColor="#180c24" stopOpacity={0.28} />
        </radialGradient>
      </defs>
      {avatar.shape === "blob" ? (
        <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={r * 0.6} fill={`url(#${lit})`} />
      ) : (
        <circle r={r} fill={`url(#${lit})`} />
      )}
      {drawn && (
        <>
          {[-1, 1].map((side) => (
            <g key={side}>
              <ellipse cx={side * r * 0.35} cy={-r * 0.1} rx={r * 0.1} ry={r * 0.14} fill={eye} />
              <circle cx={side * r * 0.35 + r * 0.04} cy={-r * 0.16} r={r * 0.04} fill="#fff" />
            </g>
          ))}
          <path
            d={`M${-r * 0.3} ${r * 0.3} Q0 ${r * 0.62} ${r * 0.3} ${r * 0.3}`}
            fill="none"
            stroke={eye}
            strokeWidth={r * 0.1}
            strokeLinecap="round"
          />
          {avatar.hair !== "none" && (
            <path
              d={`M${-r} ${-r * 0.1} A${r} ${r} 0 0 1 ${r} ${-r * 0.1} Q0 ${-r * 0.55} ${-r} ${-r * 0.1} Z`}
              fill={avatar.hair_color}
            />
          )}
        </>
      )}
      {!drawn && (
        <text
          textAnchor="middle"
          dominantBaseline="central"
          y={1}
          fill="#fff"
          fontWeight={700}
          fontSize={avatar.face === "initials" || avatar.face === "photo" ? r * 0.95 : r * 1.15}
        >
          {avatar.face === "initials" || avatar.face === "photo" ? initials : avatar.face}
        </text>
      )}
      {showPhoto && (
        <>
          <clipPath id={clip}>
            <circle r={r - 1} />
          </clipPath>
          <image
            href={photo}
            x={-r}
            y={-r}
            width={r * 2}
            height={r * 2}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clip})`}
          />
        </>
      )}
    </svg>
  );
}
