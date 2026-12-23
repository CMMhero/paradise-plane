import type { LobbyAskKind } from "@plaza/contracts";
import { DoorOpen, Footprints, HeartHandshake, X } from "lucide-react";
import { Button } from "../../components/ui/button";

/** A live chip over the room, above the toast line: a short sentence and its buttons. */
const chip =
  "pointer-events-auto flex max-w-full items-center gap-1.5 rounded-full bg-surface-1/95 py-1 pr-1 pl-3 text-12 font-medium text-primary shadow-overlay-100";

/** `/follow` is on: who you walk behind, and a Stop button (any movement stops it too). */
export function FollowChip({ name, onStop }: { name: string; onStop: () => void }) {
  return (
    <div role="status" className={chip}>
      <Footprints className="size-3.5 shrink-0 text-accent-primary" aria-hidden />
      <span className="min-w-0 truncate">Following {name}</span>
      <Button size="xs" variant="ghost" className="rounded-full" onClick={onStop}>
        Stop
      </Button>
    </div>
  );
}

/** Someone's `/follow-me` or `/carry`: nothing moves until Accept. */
export function AskChip({
  what,
  byName,
  onAccept,
  onDecline,
}: {
  what: LobbyAskKind;
  byName: string;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const Icon = what === "carry" ? HeartHandshake : Footprints;
  return (
    <div role="status" className={chip}>
      <Icon className="size-3.5 shrink-0 text-accent-primary" aria-hidden />
      <span className="min-w-0 truncate">
        {what === "carry" ? `${byName} wants to carry you` : `${byName} asks you to follow them`}
      </span>
      <Button size="xs" className="rounded-full pointer-coarse:h-9" onClick={onAccept}>
        Accept
      </Button>
      <Button size="xs" variant="ghost" className="rounded-full pointer-coarse:h-9" onClick={onDecline}>
        Decline
      </Button>
    </div>
  );
}

/** You carry someone, or someone carries you: who, and the way out. */
export function RideChip({ name, riding, onEnd }: { name: string; riding: boolean; onEnd: () => void }) {
  return (
    <div role="status" className={chip}>
      <HeartHandshake className="size-3.5 shrink-0 text-accent-primary" aria-hidden />
      <span className="min-w-0 truncate">{riding ? `${name} carries you` : `Carrying ${name}`}</span>
      <Button size="xs" variant="ghost" className="rounded-full pointer-coarse:h-9" onClick={onEnd}>
        {riding ? "Hop off" : "Put down"}
      </Button>
    </div>
  );
}

/** Someone's `/invite`: Go walks there through the doors (like the map); the cross puts it away. */
export function InviteChip({
  byName,
  roomName,
  onGo,
  onDismiss,
}: {
  byName: string;
  roomName: string;
  onGo: () => void;
  onDismiss: () => void;
}) {
  return (
    <div role="status" className={chip}>
      <DoorOpen className="size-3.5 shrink-0 text-accent-primary" aria-hidden />
      <span className="min-w-0 truncate">
        {byName} invites you to {roomName}
      </span>
      <Button size="xs" className="rounded-full" onClick={onGo}>
        Go
      </Button>
      <Button size="icon-xs" variant="ghost" className="rounded-full" aria-label="Dismiss" onClick={onDismiss}>
        <X aria-hidden />
      </Button>
    </div>
  );
}
