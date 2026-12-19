import { AVATAR_RADIUS, type LobbyAvatar } from "@plaza/contracts";

/** A character's head as a small SVG, for lists and the customiser preview. Matches the canvas drawing. */
export function AvatarSwatch({
  avatar,
  initials,
  size = 28,
}: {
  avatar: LobbyAvatar;
  initials: string;
  size?: number;
}) {
  const r = AVATAR_RADIUS;
  const ear = "rgba(0,0,0,0.18)";
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-r - 2} ${-r - 8} ${(r + 2) * 2} ${(r + 2) * 2 + 6}`}
      aria-hidden
      className="shrink-0"
    >
      {avatar.shape === "cat" &&
        [-1, 1].map((side) => (
          <path
            key={side}
            d={`M${side * r * 0.95} ${-r * 0.2} L${side * r * 0.75} ${-r * 1.35} L${side * r * 0.2} ${-r * 0.85} Z`}
            fill={avatar.color}
            stroke={ear}
          />
        ))}
      {avatar.shape === "bear" &&
        [-1, 1].map((side) => (
          <circle key={side} cx={side * r * 0.72} cy={-r * 0.78} r={r * 0.38} fill={avatar.color} stroke={ear} />
        ))}
      {avatar.shape === "bunny" &&
        [-1, 1].map((side) => (
          <ellipse
            key={side}
            cx={side * r * 0.42}
            cy={-r * 1.2}
            rx={r * 0.24}
            ry={r * 0.55}
            fill={avatar.color}
            stroke={ear}
          />
        ))}
      {avatar.shape === "blob" ? (
        <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={r * 0.6} fill={avatar.color} />
      ) : (
        <circle r={r} fill={avatar.color} />
      )}
      <text
        textAnchor="middle"
        dominantBaseline="central"
        y={1}
        fill="#fff"
        fontWeight={700}
        fontSize={avatar.face === "initials" ? r * 0.95 : r * 1.15}
      >
        {avatar.face === "initials" ? initials : avatar.face}
      </text>
    </svg>
  );
}
