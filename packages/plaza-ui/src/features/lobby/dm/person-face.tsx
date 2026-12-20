import { initialsOf, isAway, type LobbyOnline } from "@plaza/contracts";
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
}: {
  name: string;
  avatarUrl: string | null;
  online: LobbyOnline | null;
  size?: number;
}) {
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      {online ? (
        <AvatarSwatch avatar={online.avatar} initials={online.initials} photo={online.photo} size={size} />
      ) : (
        <Avatar className="size-full">
          {avatarUrl && <AvatarImage src={avatarUrl} alt="" />}
          <AvatarFallback className="text-12">{initialsOf(name)}</AvatarFallback>
        </Avatar>
      )}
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
