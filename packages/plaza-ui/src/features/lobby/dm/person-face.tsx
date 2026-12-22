import { isAway, type LobbyOnline } from "@plaza/contracts";
import { PersonAvatar, StatusDot } from "../../../components/person-avatar";

/**
 * Someone's face in the Messages panel: their real Space profile picture (initials when they have
 * none), with a dot while they are in the lobby. The lobby character stays on the canvas.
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
  return (
    <PersonAvatar
      name={name}
      url={online?.picture ?? avatarUrl ?? online?.photo}
      sub={sub}
      size={size}
      dot={online ? <StatusDot status={isAway(online) ? "away" : "online"} size={10} /> : undefined}
    />
  );
}
