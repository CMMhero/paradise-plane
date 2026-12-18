import { AVATAR_RADIUS, type LobbyAvatar } from "@plaza/contracts";

/** A character as a small SVG, for the presence list and the customiser preview. */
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
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-r - 2} ${-r - 2} ${(r + 2) * 2} ${(r + 2) * 2}`}
      aria-hidden
      className="shrink-0"
    >
      {avatar.shape === "circle" ? (
        <circle r={r} fill={avatar.color} />
      ) : (
        <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={r * 0.72} fill={avatar.color} />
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
