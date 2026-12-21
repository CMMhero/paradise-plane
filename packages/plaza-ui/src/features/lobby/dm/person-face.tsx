import { initialsOf, isAway, type LobbyOnline } from "@plaza/contracts";
import { AvatarBorder, usePersonStyles } from "../../../components/cosmetics";
import { ringWidth } from "../../../components/cosmetics/avatar-border";
import { Avatar, AvatarFallback, AvatarImage } from "../../../components/ui/avatar";
import { cn } from "../../../lib/utils";
import { AvatarSwatch } from "../avatar-swatch";

/**
 * Someone's face in the Messages panel: their lobby character while they are in the lobby, so the
 * list matches the room, and their profile picture otherwise. A green dot marks them online.
 */
export function PersonFace({
  name,
  avatarUrl,
  online,
  size = 36,
  sub,
}: {
  name: string;
  avatarUrl: string | null;
  online: LobbyOnline | null;
  size?: number;
  /** Their Collection border comes from the surrounding `PeopleStyles` (none without one). */
  sub?: string;
}) {
  const { border } = usePersonStyles(sub);
  const face = border === "none" ? size : size - 2 * ringWidth(size);
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      <AvatarBorder border={border} size={size}>
        {online ? (
          <AvatarSwatch avatar={online.avatar} initials={online.initials} photo={online.photo} size={face} />
        ) : (
          <Avatar style={{ width: face, height: face }}>
            {avatarUrl && <AvatarImage src={avatarUrl} alt="" />}
            <AvatarFallback className="text-12">{initialsOf(name)}</AvatarFallback>
          </Avatar>
        )}
      </AvatarBorder>
      {online && (
        <span
          aria-hidden
          className={cn(
            "absolute right-0 bottom-0 size-2.5 rounded-full ring-2 ring-surface-1",
            isAway(online) ? "bg-layer-3" : "bg-success-primary",
          )}
        />
      )}
    </span>
  );
}
